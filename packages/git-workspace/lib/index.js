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
import path from 'node:path';
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { cloneInto, validateParentDirectory } from "./git-clone.js";
import { normalizeRepositoryUrl, validateDirectoryName } from "./repository-url.js";
let GitWorkspaceService = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _cloneFromUrl_decorators;
    let _cloneFromUrlStream_decorators;
    return class GitWorkspaceService extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _cloneFromUrl_decorators = [Remote('cloneFromUrl')];
            _cloneFromUrlStream_decorators = [Remote({ mode: 'stream' })];
            __esDecorate(this, null, _cloneFromUrl_decorators, { kind: "method", name: "cloneFromUrl", static: false, private: false, access: { has: obj => "cloneFromUrl" in obj, get: obj => obj.cloneFromUrl }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _cloneFromUrlStream_decorators, { kind: "method", name: "cloneFromUrlStream", static: false, private: false, access: { has: obj => "cloneFromUrlStream" in obj, get: obj => obj.cloneFromUrlStream }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        lifecycle = (__runInitializers(this, _instanceExtraInitializers), new AbortController());
        constructor(ctx) {
            super(ctx, 'gitWorkspace');
            ctx.effect(() => () => {
                this.lifecycle.abort();
            }, 'git-workspace: cancel active clones on dispose');
        }
        async cloneFromUrl(request, signal) {
            return this.cloneWithProgress(request, signal);
        }
        async *cloneFromUrlStream(request, signal) {
            const queue = [];
            let wake;
            let finished = false;
            let failed = false;
            let terminalError;
            const enqueue = (frame) => {
                queue.push(frame);
                wake?.();
                wake = undefined;
            };
            const work = this.cloneWithProgress(request, signal, progress => {
                enqueue({ type: 'progress', progress });
            }).then(result => { enqueue({ type: 'result', result }); }, (error) => {
                failed = true;
                terminalError = error;
            }).finally(() => {
                finished = true;
                wake?.();
                wake = undefined;
            });
            try {
                while (true) {
                    while (queue.length > 0)
                        yield queue.shift();
                    if (finished)
                        break;
                    await new Promise(resolve => { wake = resolve; });
                }
                if (failed)
                    throw terminalError;
            }
            finally {
                void work;
            }
        }
        async cloneWithProgress(request, signal, onProgress) {
            const repository = normalizeRepositoryUrl(request.url);
            if (!repository.ok)
                return { ok: false, error: { code: 'invalid-url', message: repository.reason } };
            const parentError = await validateParentDirectory(request.parentDirectory);
            if (parentError !== undefined)
                return parentError;
            const nameError = validateDirectoryName(request.directoryName);
            if (nameError !== undefined)
                return { ok: false, error: { code: 'invalid-name', message: nameError } };
            const targetDirectory = path.resolve(request.parentDirectory, request.directoryName.trim());
            const combinedSignal = AbortSignal.any([signal, this.lifecycle.signal]);
            return cloneInto(request.parentDirectory, targetDirectory, repository.url, {
                signal: combinedSignal,
                ...(onProgress === undefined ? {} : { onProgress }),
            });
        }
    };
})();
export { GitWorkspaceService };
export default GitWorkspaceService;
//# sourceMappingURL=index.js.map