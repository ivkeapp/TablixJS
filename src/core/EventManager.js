export default class EventManager {
  constructor() {
    this.events = {};
  }

  on(event, callback) {
    if (typeof callback !== 'function') {
      console.warn(`TablixJS: listener for "${event}" must be a function.`);
      return;
    }
    if (!this.events[event]) this.events[event] = [];
    this.events[event].push(callback);
  }

  off(event, callback) {
    if (this.events[event]) {
      const index = this.events[event].indexOf(callback);
      if (index > -1) {
        this.events[event].splice(index, 1);
      }
    }
  }

  clear(event) {
    if (event) {
      this.events[event] = [];
    } else {
      this.events = {};
    }
  }

  /**
   * Call every listener of an event.
   * A listener that throws (or returns a rejected promise) is logged and does not
   * stop the other listeners or the table operation that triggered the event.
   * @returns {boolean} false when a listener threw, true otherwise
   */
  trigger(event, payload) {
    const listeners = this.events[event];
    if (!listeners || listeners.length === 0) return true;

    let completed = true;
    // Copy, so a listener that calls on()/off() does not change this loop
    listeners.slice().forEach(callback => {
      try {
        const result = callback(payload);
        if (result && typeof result.then === 'function') {
          result.then(undefined, error => this._reportListenerError(event, error));
        }
      } catch (error) {
        completed = false;
        this._reportListenerError(event, error);
      }
    });
    return completed;
  }

  _reportListenerError(event, error) {
    console.error(`TablixJS: error in "${event}" event listener:`, error);
  }
}
