// Lightweight hash router for StockFlow pages (instant zero-lag route switching)

export class Router {
  constructor(routes, defaultRoute = 'dashboard') {
    this.routes = routes;
    this.defaultRoute = defaultRoute;
    this.currentRoute = this.#readHash();
    this.onChangeCallback = null;
  }

  #readHash() {
    const hash = window.location.hash.replace('#', '').trim();
    return Object.hasOwn(this.routes, hash) ? hash : this.defaultRoute;
  }

  start(onChange) {
    this.onChangeCallback = onChange;
    window.addEventListener('hashchange', () => {
      const next = this.#readHash();
      if (next !== this.currentRoute) {
        this.currentRoute = next;
        this.onChangeCallback?.(this.currentRoute, this.routes[this.currentRoute]);
      }
    });
    this.onChangeCallback?.(this.currentRoute, this.routes[this.currentRoute]);
  }

  navigate(routeName) {
    if (!Object.hasOwn(this.routes, routeName)) return;
    this.currentRoute = routeName;
    if (window.location.hash !== `#${routeName}`) {
      window.location.hash = routeName;
    }
    this.onChangeCallback?.(this.currentRoute, this.routes[this.currentRoute]);
  }

  getRouteMeta(routeName = this.currentRoute) {
    return this.routes[routeName] || this.routes[this.defaultRoute];
  }
}
