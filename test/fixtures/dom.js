// The minimal DOM and the loader of the browser scripts, shared by the interface tests.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const projectRoot = path.join(__dirname, '..', '..');

function createDOM() {
  class TextNode {
    constructor(value) {
      this.tagName = '#TEXT';
      this.parentNode = null;
      this._textContent = String(value);
      this.children = [];
    }
    get textContent() {
      return this._textContent;
    }
    set textContent(value) {
      this._textContent = String(value);
    }
  }

  class Element {
    constructor(tagName, ownerDocument) {
      this.tagName = String(tagName).toUpperCase();
      this.ownerDocument = ownerDocument;
      this.children = [];
      this.parentNode = null;
      this.className = '';
      this.style = {};
      this.attributes = new Map();
      this.listeners = new Map();
      this._textContent = '';
      this.id = '';
      this.type = '';
      this.name = '';
      this.value = '';
      this.placeholder = '';
      this.checked = false;
      this.hidden = false;
      this.disabled = false;
      this.tabIndex = 0;
    }
    appendChild(child) {
      if (child === null || child === undefined) return child;
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    remove() {
      if (!this.parentNode) return;
      this.parentNode.children = this.parentNode.children.filter(child => child !== this);
      this.parentNode = null;
    }
    setAttribute(name, value) {
      const stringValue = String(value);
      this.attributes.set(name, stringValue);
      if (name === 'id') this.id = stringValue;
      if (name === 'class') this.className = stringValue;
    }
    getAttribute(name) {
      if (name === 'id') return this.id || null;
      if (name === 'class') return this.className || null;
      return this.attributes.has(name) ? this.attributes.get(name) : null;
    }
    removeAttribute(name) {
      this.attributes.delete(name);
    }
    addEventListener(type, handler) {
      const handlers = this.listeners.get(type) || [];
      handlers.push(handler);
      this.listeners.set(type, handlers);
    }
    removeEventListener(type, handler) {
      const handlers = this.listeners.get(type) || [];
      this.listeners.set(type, handlers.filter(item => item !== handler));
    }
    dispatchEvent(event) {
      const payload = event || {};
      if (!payload.type) throw new Error('Event type is required');
      payload.target = payload.target || this;
      payload.currentTarget = this;
      (this.listeners.get(payload.type) || []).forEach(handler => handler(payload));
      return true;
    }
    click() {
      if (this.type === 'radio') this.checked = true;
      if (this.type === 'checkbox') this.checked = !this.checked;
      if (this.type === 'radio' || this.type === 'checkbox') this.dispatchEvent({ type: 'change' });
      this.dispatchEvent({ type: 'click' });
    }
    focus() {
      this.ownerDocument.activeElement = this;
    }
    get classList() {
      const self = this;
      return {
        add: (...names) => {
          const classes = new Set(self.className.split(/\s+/).filter(Boolean));
          names.forEach(name => classes.add(name));
          self.className = [...classes].join(' ');
        },
        remove: (...names) => {
          const classes = new Set(self.className.split(/\s+/).filter(Boolean));
          names.forEach(name => classes.delete(name));
          self.className = [...classes].join(' ');
        },
        contains: name => self.className.split(/\s+/).filter(Boolean).includes(name)
      };
    }
    matches(selector) {
      const simple = selector.trim();
      if (!simple) return false;
      if (simple.startsWith('#')) return this.id === simple.slice(1);
      if (simple.startsWith('.')) return this.classList.contains(simple.slice(1));

      const attributeMatch = simple.match(/^([a-z0-9-]+)?\[([^=\]]+)(?:="([^"]*)")?\]$/i);
      if (attributeMatch) {
        const [, tag, attribute, expected] = attributeMatch;
        if (tag && this.tagName !== tag.toUpperCase()) return false;
        const actual = this.getAttribute(attribute) ?? this[attribute];
        return expected === undefined ? actual !== undefined && actual !== null : String(actual) === expected;
      }

      const tagClassMatch = simple.match(/^([a-z0-9-]+)\.([a-z0-9_-]+)$/i);
      if (tagClassMatch) {
        return this.tagName === tagClassMatch[1].toUpperCase() && this.classList.contains(tagClassMatch[2]);
      }
      return this.tagName === simple.toUpperCase();
    }
    querySelectorAll(selector) {
      const selectors = selector.split(',').map(item => item.trim()).filter(Boolean);
      const results = [];
      const visit = node => {
        if (node !== this && selectors.some(item => node.matches && node.matches(item))) results.push(node);
        (node.children || []).forEach(visit);
      };
      this.children.forEach(visit);
      return results;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
    get textContent() {
      return this._textContent + this.children.map(child => child.textContent || '').join('');
    }
    set textContent(value) {
      this._textContent = value === null || value === undefined ? '' : String(value);
      this.children = [];
    }
    set innerHTML(value) {
      this._textContent = value ? String(value) : '';
      this.children = [];
    }
    get innerHTML() {
      return this.textContent;
    }
  }

  const documentListeners = new Map();
  const document = {
    readyState: 'loading',
    activeElement: null,
    createElement: tag => new Element(tag, document),
    createTextNode: value => new TextNode(value),
    addEventListener: (type, handler) => {
      const handlers = documentListeners.get(type) || [];
      handlers.push(handler);
      documentListeners.set(type, handlers);
      if (type === 'DOMContentLoaded') handler({ type });
    },
    removeEventListener: (type, handler) => {
      const handlers = documentListeners.get(type) || [];
      documentListeners.set(type, handlers.filter(item => item !== handler));
    }
  };
  document.body = new Element('body', document);
  const app = new Element('div', document);
  app.id = 'app';
  document.body.appendChild(app);
  document.getElementById = id => {
    if (id === 'app') return app;
    return document.body.querySelector(`#${id}`);
  };
  document.querySelector = selector => document.body.querySelector(selector);
  document.querySelectorAll = selector => document.body.querySelectorAll(selector);

  const storage = new Map();
  const window = {
    location: { href: 'http://localhost:4173/' },
    localStorage: {
      getItem: key => storage.has(key) ? storage.get(key) : null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key)
    },
    matchMedia: () => ({ matches: false }),
    scrollTo() {}
  };
  return { document, window, root: app };
}

// Each source is compiled once per test file and then run in every new context: the data scripts are large.
const compiled = new Map();
function run(context, name) {
  if (!compiled.has(name)) compiled.set(name, new vm.Script(fs.readFileSync(path.join(projectRoot, name), 'utf8'), { filename: name }));
  compiled.get(name).runInContext(context);
}

function loadScript(dom, configData) {
  const context = {
    console,
    document: dom.document,
    window: dom.window,
    navigator: {},
    fetch: async url => {
      const data = typeof configData === 'function' ? configData(url) : configData;
      return { ok: !!data, status: data ? 200 : 404, json: async () => data };
    },
    URL,
    Blob,
    setTimeout,
    clearTimeout
  };
  vm.createContext(context);
  for (const name of ['themes.js', 'theme-glass.js', 'rules.js', 'levelup-data.js', 'levelup-rules.js', 'creation-options.js', 'lss-export.js', 'lss-import.js', 'spell-info.js', 'rules-2024.js', 'spells-2024.js', 'creation-2024.js', 'classes-2024.js', 'advancement-2024.js', 'editions.js', 'wizard-steps.js', 'wizard-ui.js', 'levelup-ui.js', 'script.js']) run(context, name);
  return context;
}

async function flush() {
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
}

function readConfig() {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, 'config.json'), 'utf8'));
}

const editionConfigs = url => JSON.parse(fs.readFileSync(path.join(projectRoot, url), 'utf8'));
const pickEdition = async (dom, id) => { dom.root.querySelector(`[data-edition="${id}"]`).click(); await flush(); await flush(); };
const lssFile = (name, text) => ({name, size: text.length, text: async () => text});
const buttonNamed = (root, text) => root.querySelectorAll('button').find(node => node.textContent === text) || null;

async function chooseLssFile(dom, file) {
  const input = dom.root.querySelector('input[type="file"]');
  input.files = [file];
  input.dispatchEvent({ type: 'change' });
  await flush();
}

module.exports = {createDOM, loadScript, flush, readConfig, editionConfigs, pickEdition, lssFile, buttonNamed, chooseLssFile};
