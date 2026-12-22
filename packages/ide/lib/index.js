var __runInitializers = (this && this.__runInitializers) || function (thisArg, initializers, value) {
    var useValue = arguments.length > 2;
    for (var i = 0; i < initializers.length; i++) {
        value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
    }
    return useValue ? value : void 0;
};
var __esDecorate = (this && this.__esDecorate) || function (ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
    function accept(f) { if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected"); return f; }
    var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
    var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
    var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
    var _, done = false;
    for (var i = decorators.length - 1; i >= 0; i--) {
        var context = {};
        for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
        for (var p in contextIn.access) context.access[p] = contextIn.access[p];
        context.addInitializer = function (f) { if (done) throw new TypeError("Cannot add initializers after decoration has completed"); extraInitializers.push(accept(f || null)); };
        var result = (0, decorators[i])(kind === "accessor" ? { get: descriptor.get, set: descriptor.set } : descriptor[key], context);
        if (kind === "accessor") {
            if (result === void 0) continue;
            if (result === null || typeof result !== "object") throw new TypeError("Object expected");
            if (_ = accept(result.get)) descriptor.get = _;
            if (_ = accept(result.set)) descriptor.set = _;
            if (_ = accept(result.init)) initializers.unshift(_);
        }
        else if (_ = accept(result)) {
            if (kind === "field") initializers.unshift(_);
            else descriptor[key] = _;
        }
    }
    if (target) Object.defineProperty(target, contextIn.name, descriptor);
    done = true;
};
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { IdeFiles } from "./ide-files.js";
import { openNativeWindow, pickNativeDirectory } from "./native-window.js";
let CodeIdeService = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _openWindow_decorators;
    let _pickFolder_decorators;
    let _target_decorators;
    let _importExternal_decorators;
    let _list_decorators;
    let _read_decorators;
    let _write_decorators;
    let _rename_decorators;
    let _remove_decorators;
    let _createDirectory_decorators;
    let _renameDirectory_decorators;
    let _removeDirectory_decorators;
    let _reveal_decorators;
    let _ports_decorators;
    let _filesOf_decorators;
    let _search_decorators;
    let _asset_decorators;
    let _environment_decorators;
    let _typecheck_decorators;
    return class CodeIdeService extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _openWindow_decorators = [Remote('ideOpenWindow')];
            _pickFolder_decorators = [Remote('idePickFolder')];
            _target_decorators = [Remote('ideTarget')];
            _importExternal_decorators = [Remote('ideImportExternal')];
            _list_decorators = [Remote('ideList')];
            _read_decorators = [Remote('ideRead')];
            _write_decorators = [Remote('ideWrite')];
            _rename_decorators = [Remote('ideRename')];
            _remove_decorators = [Remote('ideRemove')];
            _createDirectory_decorators = [Remote('ideCreateDirectory')];
            _renameDirectory_decorators = [Remote('ideRenameDirectory')];
            _removeDirectory_decorators = [Remote('ideRemoveDirectory')];
            _reveal_decorators = [Remote('ideReveal')];
            _ports_decorators = [Remote('idePorts')];
            _filesOf_decorators = [Remote('ideFiles')];
            _search_decorators = [Remote('ideSearch')];
            _asset_decorators = [Remote('ideAsset')];
            _environment_decorators = [Remote('ideEnvironment')];
            _typecheck_decorators = [Remote('ideTypecheck')];
            __esDecorate(this, null, _openWindow_decorators, { kind: "method", name: "openWindow", static: false, private: false, access: { has: obj => "openWindow" in obj, get: obj => obj.openWindow }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _pickFolder_decorators, { kind: "method", name: "pickFolder", static: false, private: false, access: { has: obj => "pickFolder" in obj, get: obj => obj.pickFolder }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _target_decorators, { kind: "method", name: "target", static: false, private: false, access: { has: obj => "target" in obj, get: obj => obj.target }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _importExternal_decorators, { kind: "method", name: "importExternal", static: false, private: false, access: { has: obj => "importExternal" in obj, get: obj => obj.importExternal }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _list_decorators, { kind: "method", name: "list", static: false, private: false, access: { has: obj => "list" in obj, get: obj => obj.list }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _read_decorators, { kind: "method", name: "read", static: false, private: false, access: { has: obj => "read" in obj, get: obj => obj.read }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _write_decorators, { kind: "method", name: "write", static: false, private: false, access: { has: obj => "write" in obj, get: obj => obj.write }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _rename_decorators, { kind: "method", name: "rename", static: false, private: false, access: { has: obj => "rename" in obj, get: obj => obj.rename }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _remove_decorators, { kind: "method", name: "remove", static: false, private: false, access: { has: obj => "remove" in obj, get: obj => obj.remove }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _createDirectory_decorators, { kind: "method", name: "createDirectory", static: false, private: false, access: { has: obj => "createDirectory" in obj, get: obj => obj.createDirectory }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _renameDirectory_decorators, { kind: "method", name: "renameDirectory", static: false, private: false, access: { has: obj => "renameDirectory" in obj, get: obj => obj.renameDirectory }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _removeDirectory_decorators, { kind: "method", name: "removeDirectory", static: false, private: false, access: { has: obj => "removeDirectory" in obj, get: obj => obj.removeDirectory }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _reveal_decorators, { kind: "method", name: "reveal", static: false, private: false, access: { has: obj => "reveal" in obj, get: obj => obj.reveal }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _ports_decorators, { kind: "method", name: "ports", static: false, private: false, access: { has: obj => "ports" in obj, get: obj => obj.ports }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _filesOf_decorators, { kind: "method", name: "filesOf", static: false, private: false, access: { has: obj => "filesOf" in obj, get: obj => obj.filesOf }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _search_decorators, { kind: "method", name: "search", static: false, private: false, access: { has: obj => "search" in obj, get: obj => obj.search }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _asset_decorators, { kind: "method", name: "asset", static: false, private: false, access: { has: obj => "asset" in obj, get: obj => obj.asset }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _environment_decorators, { kind: "method", name: "environment", static: false, private: false, access: { has: obj => "environment" in obj, get: obj => obj.environment }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _typecheck_decorators, { kind: "method", name: "typecheck", static: false, private: false, access: { has: obj => "typecheck" in obj, get: obj => obj.typecheck }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        static inject = ['sessions', 'workingDirectory', 'fs'];
        files = __runInitializers(this, _instanceExtraInitializers);
        context;
        constructor(ctx) {
            super(ctx, 'codeIde');
            this.context = ctx;
            this.files = new IdeFiles(ctx);
        }
        windowUrl(sessionId, native = false) {
            const context = this.context;
            const webServer = context.get('webServer');
            if (webServer === undefined)
                return undefined;
            const webApp = context.get('webApp');
            const base = typeof webApp?.getAdvertisedUrl === 'function'
                ? webApp.getAdvertisedUrl()
                : webServer.getOrigin();
            const entries = [];
            context.emit(webServer, 'webserver/entry-url', base, entries);
            const entry = entries.find(candidate => typeof candidate.url === 'string' && candidate.url.includes('token='))
                ?? entries.find(candidate => typeof candidate.url === 'string');
            if (typeof entry?.url !== 'string')
                return undefined;
            const url = new URL(entry.url);
            const hash = new URLSearchParams({ 'ide-window': '1', session: sessionId });
            if (native)
                hash.set('native', '1');
            url.hash = hash.toString();
            return url.href;
        }
        launchWindow(url) {
            const spawnDetached = (command, args) => {
                try {
                    const child = spawn(command, [...args], { detached: true, stdio: 'ignore' });
                    child.on('error', () => undefined);
                    child.unref();
                    return true;
                }
                catch {
                    return false;
                }
            };
            if (process.platform === 'darwin') {
                const browsers = [
                    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
                    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
                ];
                const browser = browsers.find(path => existsSync(path));
                if (browser !== undefined) {
                    const appName = browser.includes('Google Chrome') ? 'Google Chrome' : 'Microsoft Edge';
                    return spawnDetached('/usr/bin/open', ['-na', appName, '--args', `--app=${url}`, '--disable-features=Translate,TranslateUI', '--disable-translate']);
                }
                return spawnDetached('/usr/bin/open', [url]);
            }
            if (process.platform === 'win32') {
                const programFiles = process.env.PROGRAMFILES ?? 'C:\\Program Files';
                const browsers = [
                    join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
                    join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
                ];
                const browser = browsers.find(path => existsSync(path));
                if (browser !== undefined)
                    return spawnDetached(browser, [`--app=${url}`, '--disable-features=Translate,TranslateUI', '--disable-translate']);
                return spawnDetached('cmd', ['/c', 'start', '', url]);
            }
            for (const browser of ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge']) {
                const found = spawnDetached(browser, [`--app=${url}`, '--disable-features=Translate,TranslateUI', '--disable-translate']);
                if (found)
                    return true;
            }
            return spawnDetached('xdg-open', [url]);
        }
        async openWindow(sessionId) {
            if (process.platform === 'darwin') {
                const url = this.windowUrl(sessionId, true);
                if (url === undefined) {
                    return { ok: false, error: { code: 'IO_ERROR', message: 'Desktop window URL is unavailable' } };
                }
                const opened = await openNativeWindow(url, sessionId);
                if (!opened.ok) {
                    return { ok: false, error: { code: 'IO_ERROR', message: opened.error ?? 'Could not open DSH window' } };
                }
                return { ok: true, value: { opened: true } };
            }
            const url = this.windowUrl(sessionId);
            if (url === undefined) {
                return { ok: false, error: { code: 'IO_ERROR', message: 'Desktop browser window is unavailable' } };
            }
            if (!this.launchWindow(url)) {
                return { ok: false, error: { code: 'IO_ERROR', message: 'Could not launch browser window' } };
            }
            return { ok: true, value: { opened: true } };
        }
        async pickFolder(sessionId) {
            const target = await this.files.target(sessionId);
            if (!target.ok)
                return target;
            const picked = await pickNativeDirectory(sessionId, 'Select Workspace Directory', target.value.root);
            if (!picked.ok) {
                return { ok: false, error: { code: 'IO_ERROR', message: picked.error ?? 'Could not open folder chooser' } };
            }
            return { ok: true, value: { path: picked.path ?? null } };
        }
        target(sessionId) {
            return this.files.target(sessionId);
        }
        importExternal(sessionId, request, signal) {
            return this.files.importExternal(sessionId, request, signal);
        }
        list(sessionId, path, signal) {
            return this.files.list(sessionId, path, signal);
        }
        read(sessionId, path, signal) {
            return this.files.read(sessionId, path, signal);
        }
        write(sessionId, request, signal) {
            return this.files.write(sessionId, request, signal);
        }
        rename(sessionId, request, signal) {
            return this.files.rename(sessionId, request, signal);
        }
        remove(sessionId, request, signal) {
            return this.files.remove(sessionId, request, signal);
        }
        createDirectory(sessionId, request, signal) {
            return this.files.createDirectory(sessionId, request, signal);
        }
        renameDirectory(sessionId, request, signal) {
            return this.files.renameDirectory(sessionId, request, signal);
        }
        removeDirectory(sessionId, request, signal) {
            return this.files.removeDirectory(sessionId, request, signal);
        }
        reveal(sessionId, request, signal) {
            return this.files.reveal(sessionId, request, signal);
        }
        ports(sessionId, signal) {
            return this.files.ports(sessionId, signal);
        }
        filesOf(sessionId, signal) {
            return this.files.files(sessionId, signal);
        }
        search(sessionId, request, signal) {
            return this.files.search(sessionId, request, signal);
        }
        asset(sessionId, path, signal) {
            return this.files.asset(sessionId, path, signal);
        }
        environment(sessionId, signal) {
            return this.files.environment(sessionId, signal);
        }
        typecheck(sessionId, signal) {
            return this.files.typecheck(sessionId, signal);
        }
    };
})();
export { CodeIdeService };
export default CodeIdeService;
//# sourceMappingURL=index.js.map