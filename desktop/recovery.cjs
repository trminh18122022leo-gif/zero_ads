'use strict';
// Pure retry budget, tested without Electron. An explicit user retry resets budget.
class RetryBudget {
  constructor(delays=[1000,3000],stableMs=60000){this.delays=delays;this.stableMs=stableMs;this.reset();}
  reset(){this.attempts=0;this.readyAt=null;}
  ready(now){this.readyAt=now;}
  fail(now){if(this.readyAt!==null&&now-this.readyAt>=this.stableMs)this.attempts=0;this.readyAt=null;return this.attempts<this.delays.length?this.delays[this.attempts++]:null;}
}
module.exports={RetryBudget};
