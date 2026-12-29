/* EloScope — мост к Stockfish в Web Worker со строгой очередью UCI-задач */
(function (global) {
  'use strict';

  class UciTask {
    constructor(engine) {
      this.engine = engine;
      this.waiters = [];
      this.infoLines = [];
    }

    handleLine(line) {
      if (line.indexOf('info ') === 0) this.infoLines.push(line);
      for (var i = 0; i < this.waiters.length; i++) {
        var waiter = this.waiters[i];
        if (waiter.predicate(line)) {
          this.waiters.splice(i, 1);
          clearTimeout(waiter.timer);
          waiter.resolve(line);
          return;
        }
      }
    }

    fail(error) {
      while (this.waiters.length) {
        var waiter = this.waiters.shift();
        clearTimeout(waiter.timer);
        waiter.reject(error);
      }
    }

    send(command) {
      this.engine._post(command);
    }

    expect(command, predicate, timeoutMs) {
      var self = this;
      return new Promise(function (resolve, reject) {
        var waiter = {
          predicate: predicate,
          resolve: resolve,
          reject: reject,
          timer: null
        };
        waiter.timer = setTimeout(function () {
          var idx = self.waiters.indexOf(waiter);
          if (idx === -1) return;
          self.waiters.splice(idx, 1);
          self.engine._post('stop');
          reject(new Error('Движок не ответил вовремя'));
        }, timeoutMs || 15000);
        self.waiters.push(waiter);
        if (command) self.send(command);
      });
    }
  }

  class EngineController {
    constructor(options) {
      options = options || {};
      this.workerPath = options.workerPath || './engine/stockfish-19-lite-single.js';
      this.onProgress = options.onProgress || null;
      this.onReady = options.onReady || null;
      this.onError = options.onError || null;
      this.ready = false;
      this._queue = Promise.resolve();
      this._active = null;
      this._generation = 0;
      this._worker = null;
      this._error = null;
      this._spawn();
    }

    _spawn() {
      var self = this;
      try {
        this._worker = new Worker(this.workerPath);
      } catch (err) {
        if (this.onError) this.onError(err);
        return;
      }

      this._worker.onmessage = function (event) {
        var line = typeof event.data === 'string' ? event.data : '';
        if (self._active) self._active.handleLine(line);
      };

      this._worker.onerror = function (event) {
        var err = new Error('Ошибка загрузки движка: ' + (event.message || 'wasm/worker'));
        self._error = err;
        if (self._active) self._active.fail(err);
        if (self.onError) self.onError(err);
      };

      // Прогресс загрузки WASM (поддерживается stockfish.js 19 через MessageChannel)
      if (typeof MessageChannel !== 'undefined') {
        var channel = new MessageChannel();
        channel.port1.onmessage = function (event) {
          if (self.onProgress && event.data && typeof event.data.percent === 'number') {
            self.onProgress(event.data);
          }
        };
        this._worker.postMessage({ progressPort: channel.port2 }, [channel.port2]);
        this._worker.postMessage('setoption name CanOutputEngineDownloadProgress value true');
      }
    }

    _post(command) {
      if (this._worker) this._worker.postMessage(command);
    }

    _enqueue(runner) {
      var self = this;
      var generation = this._generation;
      var promise = this._queue.then(function () {
        if (generation !== self._generation) return null;
        if (self._error) throw self._error;
        var task = new UciTask(self);
        self._active = task;
        return Promise.resolve()
          .then(function () { return runner(task); })
          .catch(function (err) {
            if (self.onError) self.onError(err);
            throw err;
          })
          .finally(function () {
            if (self._active === task) self._active = null;
          });
      });
      // Ошибка одной задачи не должна ломать всю очередь
      this._queue = promise.catch(function () {});
      return promise;
    }

    /* Отменить все отложенные задачи и прервать текущий поиск */
    cancelAll() {
      this._generation += 1;
      this._post('stop');
    }

    init() {
      var self = this;
      return this._enqueue(function (task) {
        return task.expect('uci', function (line) { return line === 'uciok'; }, 180000)
          .then(function () {
            task.send('setoption name Hash value 32');
            return task.expect('isready', function (line) { return line === 'readyok'; }, 20000);
          })
          .then(function () {
            self.ready = true;
            if (self.onReady) self.onReady();
            return true;
          });
      });
    }

    /* Ход соперника с ограничением силы по UCI_Elo */
    getBestMove(fen, targetElo, moveTimeMs, options) {
      options = options || {};
      var self = this;
      return this._enqueue(function (task) {
        var requested = Number(targetElo) || 1500;
        var elo = Math.min(3190, Math.max(1320, Math.round(requested)));
        var weak = requested < 1320;
        var time = Math.max(30, Math.round(moveTimeMs || 300));

        task.send('setoption name UCI_LimitStrength value true');
        task.send('setoption name UCI_Elo value ' + elo);
        task.send('setoption name MultiPV value ' + (weak ? 2 : 1));

        return task.expect('isready', function (line) { return line === 'readyok'; }, 10000)
          .then(function () {
            task.infoLines.length = 0;
            task.send('position fen ' + fen);
            var go = 'go movetime ' + time;
            // При рейтинге ниже минимума UCI_Elo (1320) ослабляем движок глубиной
            if (weak) go += ' depth ' + (Math.random() < 0.5 ? 2 : 3);
            return task.expect(go, function (line) { return line.indexOf('bestmove ') === 0; }, time + 15000);
          })
          .then(function (line) {
            if (!line || line.indexOf('bestmove (none)') !== -1) return null;
            var match = /bestmove\s+(\S+)/.exec(line);
            var move = match ? match[1] : null;

            // Для очень слабого соперника иногда берём 2-ю линию MultiPV,
            // но только если она не проигрывает мат и не теряет больше ~1,5 пешки
            if (weak && move) {
              var deficit = 1320 - requested;
              var secondChance = Math.min(0.3, Math.max(0.15, 0.15 + deficit / 2000));
              if (Math.random() < secondChance) {
                var second = self._secondPvMove(task.infoLines);
                if (second && (!options.isLegalMove || options.isLegalMove(second))) {
                  move = second;
                }
              }
            }
            return move;
          });
      });
    }

    /* Честная оценка позиции в сантипешках от лица белых */
    evaluatePosition(fen, depth, maxTimeMs) {
      var self = this;
      var targetDepth = Math.max(1, Math.round(depth || 10));
      var capMs = Math.max(50, Math.round(maxTimeMs || 600));
      return this._enqueue(function (task) {
        task.send('setoption name UCI_LimitStrength value false');
        task.send('setoption name MultiPV value 2');
        return task.expect('isready', function (line) { return line === 'readyok'; }, 10000)
          .then(function () {
            task.infoLines.length = 0;
            task.send('position fen ' + fen);
            return task.expect(
              'go depth ' + targetDepth + ' movetime ' + capMs,
              function (line) { return line.indexOf('bestmove ') === 0; },
              capMs + 15000
            );
          })
          .then(function (bestmoveLine) {
            var evaluation = self._parseEval(task.infoLines, fen);
            if (evaluation && bestmoveLine) {
              var m = /bestmove\s+(\S+)/.exec(bestmoveLine);
              if (m && m[1] !== '(none)') evaluation.bestMove = m[1];
            }
            return evaluation;
          });
      });
    }

    /* Безопасный ход из 2-й линии MultiPV: без мата противнику и без грубой потери материала */
    _secondPvMove(lines) {
      var re = /info depth (\d+)\b.*multipv ([12])\b.*score (cp|mate) (-?\d+)\b.*\bpv (\S+)/;
      var byDepth = {};
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (/\b(lowerbound|upperbound)\b/.test(line)) continue;
        var m = re.exec(line);
        if (!m) continue;
        var depth = parseInt(m[1], 10);
        var slot = byDepth[depth] || (byDepth[depth] = {});
        var type = m[3], value = parseInt(m[4], 10);
        slot[m[2]] = {
          move: m[5],
          type: type,
          value: value,
          score: type === 'mate' ? (value >= 0 ? 10000 : -10000) : value
        };
      }

      var depths = Object.keys(byDepth).map(Number).sort(function (a, b) { return b - a; });
      for (var d = 0; d < depths.length; d++) {
        var pair = byDepth[depths[d]];
        if (!pair['1'] || !pair['2']) continue;
        var first = pair['1'], second = pair['2'];
        if (second.move === first.move) return null;
        if (second.type === 'mate' && second.value < 0) return null; // ход ведёт к мату
        if (first.score - second.score > 150) return null;           // слишком большой провал
        return second.move;
      }
      return null;
    }

    _parseEval(lines, fen) {
      var scoreRe = /\bscore (cp|mate) (-?\d+)/;
      var clean = [], fallback = [];
      for (var i = 0; i < lines.length; i++) {
        if (!scoreRe.test(lines[i])) continue;
        fallback.push(lines[i]);
        if (!/\b(lowerbound|upperbound)\b/.test(lines[i])) clean.push(lines[i]);
      }
      var all = clean.length ? clean : fallback;
      var pool = all.filter(function (l) { return !/ multipv 2 /.test(l); });
      var alt = all.filter(function (l) { return / multipv 2 /.test(l); }).pop();
      var am = alt && scoreRe.exec(alt);
      var second = am ? (am[1] === 'mate' ? (+am[2] > 0 ? 10000 : -10000) : +am[2]) : null;
      if (second !== null && fen.split(' ')[1] === 'b') second = -second;
      if (!pool.length) return null;

      var last = pool[pool.length - 1];
      var match = scoreRe.exec(last);
      var type = match[1];
      var value = parseInt(match[2], 10);
      var cp = type === 'mate' ? (value > 0 ? 10000 : -10000) : value;

      // Stockfish отдаёт оценку относительно стороны, чья очередь ходить
      if (fen.split(' ')[1] === 'b') cp = -cp;

      var depthMatch = /info depth (\d+)/.exec(last);
      return {
        cp: cp,
        second: second,
        mate: type === 'mate' ? value : null,
        depth: depthMatch ? parseInt(depthMatch[1], 10) : 0
      };
    }

    quit() {
      this.cancelAll();
      this._post('quit');
      if (this._worker) this._worker.terminate();
      this._worker = null;
    }
  }

  global.EloEngine = EngineController;
})(window);
