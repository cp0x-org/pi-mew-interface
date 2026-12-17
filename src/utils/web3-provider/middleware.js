class Middleware {
  constructor() {
    this.middlewares = [];
  }
  use(fn) {
    this.middlewares.push(fn);
  }
  executeMiddleware(req, res, done) {
    this.middlewares.reduceRight(
      (next, mw) => () => {
        try {
          const maybePromise = mw(req, res, next);
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(err => done(err));
          }
        } catch (err) {
          done(err);
        }
      },
      () => done(null)
    )(req, res);
  }
  run(req, res) {
    return new Promise((resolve, reject) => {
      this.executeMiddleware(req, res, err => {
        if (err) reject(err);
        else resolve();
      });
    });
  }
}
export default Middleware;
