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
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { defaultStoreEnvironment, SkillsRulesStore } from "./store.js";
let SkillsRulesService = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _list_decorators;
    let _read_decorators;
    let _saveSkill_decorators;
    let _createSkill_decorators;
    let _saveRule_decorators;
    let _deleteItem_decorators;
    return class SkillsRulesService extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _list_decorators = [Remote('list')];
            _read_decorators = [Remote('read')];
            _saveSkill_decorators = [Remote('saveSkill')];
            _createSkill_decorators = [Remote('createSkill')];
            _saveRule_decorators = [Remote('saveRule')];
            _deleteItem_decorators = [Remote('deleteItem')];
            __esDecorate(this, null, _list_decorators, { kind: "method", name: "list", static: false, private: false, access: { has: obj => "list" in obj, get: obj => obj.list }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _read_decorators, { kind: "method", name: "read", static: false, private: false, access: { has: obj => "read" in obj, get: obj => obj.read }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _saveSkill_decorators, { kind: "method", name: "saveSkill", static: false, private: false, access: { has: obj => "saveSkill" in obj, get: obj => obj.saveSkill }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _createSkill_decorators, { kind: "method", name: "createSkill", static: false, private: false, access: { has: obj => "createSkill" in obj, get: obj => obj.createSkill }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _saveRule_decorators, { kind: "method", name: "saveRule", static: false, private: false, access: { has: obj => "saveRule" in obj, get: obj => obj.saveRule }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _deleteItem_decorators, { kind: "method", name: "deleteItem", static: false, private: false, access: { has: obj => "deleteItem" in obj, get: obj => obj.deleteItem }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        static inject = ['workspaceRegistry'];
        store = __runInitializers(this, _instanceExtraInitializers);
        constructor(ctx) {
            super(ctx, 'skillsRules');
            this.store = new SkillsRulesStore(defaultStoreEnvironment());
        }
        resolveWorkspace(workspaceId) {
            if (workspaceId === undefined || workspaceId === '')
                return null;
            const registry = this.ctx.workspaceRegistry;
            if (registry === undefined)
                throw new Error('Workspace registry is unavailable');
            const record = registry.list().find(candidate => String(candidate.id) === workspaceId);
            if (record === undefined)
                throw new Error('Workspace not found');
            return { workspaceId, title: record.title, path: record.path };
        }
        workspaceOf(request) {
            return request.scope === 'project' ? this.resolveWorkspace(request.workspaceId) : null;
        }
        list(request) {
            return this.store.list(request, this.workspaceOf(request));
        }
        read(request) {
            return this.store.read(request, this.workspaceOf(request));
        }
        saveSkill(request) {
            return this.store.saveSkill(request, this.workspaceOf(request));
        }
        createSkill(request) {
            return this.store.createSkill(request, this.workspaceOf(request));
        }
        saveRule(request) {
            return this.store.saveRule(request, this.workspaceOf(request));
        }
        deleteItem(request) {
            return this.store.deleteItem(request, this.workspaceOf(request));
        }
    };
})();
export { SkillsRulesService };
export default SkillsRulesService;
//# sourceMappingURL=index.js.map