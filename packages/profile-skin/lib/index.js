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
import os from 'node:os';
import path from 'node:path';
import { TypertRemoteService, Remote } from '@deepseek-ai/dsh-typert-protocol';
import { ProfileSkinStore } from "./store.js";
let ProfileSkinService = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _readSkin_decorators;
    let _writeSkin_decorators;
    let _clearSkin_decorators;
    return class ProfileSkinService extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _readSkin_decorators = [Remote('readSkin')];
            _writeSkin_decorators = [Remote('writeSkin')];
            _clearSkin_decorators = [Remote('clearSkin')];
            __esDecorate(this, null, _readSkin_decorators, { kind: "method", name: "readSkin", static: false, private: false, access: { has: obj => "readSkin" in obj, get: obj => obj.readSkin }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _writeSkin_decorators, { kind: "method", name: "writeSkin", static: false, private: false, access: { has: obj => "writeSkin" in obj, get: obj => obj.writeSkin }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _clearSkin_decorators, { kind: "method", name: "clearSkin", static: false, private: false, access: { has: obj => "clearSkin" in obj, get: obj => obj.clearSkin }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        store = __runInitializers(this, _instanceExtraInitializers);
        constructor(ctx) {
            super(ctx, 'profileSkin');
            const home = process.env.DSH_HOME?.trim() || path.join(os.homedir(), '.dsh');
            this.store = new ProfileSkinStore(path.join(home, 'plugin-data', 'profile-skin'));
        }
        readSkin() {
            return this.store.get();
        }
        writeSkin(request) {
            return this.store.save(request);
        }
        clearSkin() {
            return this.store.reset();
        }
    };
})();
export { ProfileSkinService };
export default ProfileSkinService;
//# sourceMappingURL=index.js.map