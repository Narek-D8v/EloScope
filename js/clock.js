/* EloScope — точные часы на performance.now() без накопления ошибки */
(function (global) {
  'use strict';

  function formatTime(ms) {
    var clamped = Math.max(0, ms);
    if (clamped < 10000) {
      // Последние 10 секунд показываем с десятыми, как в онлайн-шахматах
      return (Math.ceil(clamped / 100) / 10).toFixed(1);
    }
    var totalSeconds = Math.ceil(clamped / 1000);
    var minutes = Math.floor(totalSeconds / 60);
    var seconds = totalSeconds % 60;
    return minutes + ':' + (seconds < 10 ? '0' : '') + seconds;
  }

  class ChessClock {
    constructor(options) {
      options = options || {};
      this.baseMs = options.baseMs || 60000;
      this.incMs = options.incMs || 0;
      this.onTick = options.onTick || function () {};
      this.onFlag = options.onFlag || function () {};
      this.savedMs = this.baseMs;
      this.turnStartedAt = 0;
      this.running = false;
      this.flagged = false;
      this._timer = null;
    }

    configure(baseMs, incMs) {
      this.baseMs = baseMs;
      this.incMs = incMs;
      this.reset();
    }

    reset() {
      this._stopTimer();
      this.savedMs = this.baseMs;
      this.turnStartedAt = 0;
      this.running = false;
      this.flagged = false;
      this.onTick(this);
    }

    start() {
      if (this.running || this.flagged) return;
      this.turnStartedAt = performance.now();
      this.running = true;
      this._timer = setInterval(() => this._tick(), 100);
      this.onTick(this);
    }

    stop() {
      if (!this.running) return this.savedMs;
      var left = this.remainingMs();
      this.savedMs = Math.max(0, left);
      this.running = false;
      this._stopTimer();
      this.onTick(this);
      return this.savedMs;
    }

    addIncrement() {
      if (this.flagged) return;
      this.savedMs = this.remainingMs() + this.incMs;
      this.onTick(this);
    }

    remainingMs() {
      if (!this.running) return Math.max(0, this.savedMs);
      return Math.max(0, this.savedMs - (performance.now() - this.turnStartedAt));
    }

    isRunning() {
      return this.running;
    }

    _tick() {
      if (this.remainingMs() <= 0) {
        this.savedMs = 0;
        this.running = false;
        this.flagged = true;
        this._stopTimer();
        this.onTick(this);
        this.onFlag(this);
        return;
      }
      this.onTick(this);
    }

    _stopTimer() {
      if (this._timer !== null) {
        clearInterval(this._timer);
        this._timer = null;
      }
    }
  }

  ChessClock.format = formatTime;
  global.EloClock = ChessClock;
})(window);
