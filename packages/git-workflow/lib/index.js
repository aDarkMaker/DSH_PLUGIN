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
import { abortMerge, commit, createBranch, discard, fetchAll, mergeBranch, publish, pull, push, readDiff, readGraph, readSnapshot, stage, switchBranch, unstage, } from "./git-service.js";
let GitWorkflowService = (() => {
    let _classSuper = TypertRemoteService;
    let _instanceExtraInitializers = [];
    let _snapshot_decorators;
    let _graph_decorators;
    let _diff_decorators;
    let _switchBranch_decorators;
    let _createBranch_decorators;
    let _mergeBranch_decorators;
    let _abortMerge_decorators;
    let _stage_decorators;
    let _unstage_decorators;
    let _discard_decorators;
    let _commit_decorators;
    let _fetch_decorators;
    let _pull_decorators;
    let _push_decorators;
    let _publish_decorators;
    return class GitWorkflowService extends _classSuper {
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            _snapshot_decorators = [Remote('snapshot')];
            _graph_decorators = [Remote('graph')];
            _diff_decorators = [Remote('diff')];
            _switchBranch_decorators = [Remote('switchBranch')];
            _createBranch_decorators = [Remote('createBranch')];
            _mergeBranch_decorators = [Remote('mergeBranch')];
            _abortMerge_decorators = [Remote('abortMerge')];
            _stage_decorators = [Remote('stage')];
            _unstage_decorators = [Remote('unstage')];
            _discard_decorators = [Remote('discard')];
            _commit_decorators = [Remote('commit')];
            _fetch_decorators = [Remote('fetch')];
            _pull_decorators = [Remote('pull')];
            _push_decorators = [Remote('push')];
            _publish_decorators = [Remote('publish')];
            __esDecorate(this, null, _snapshot_decorators, { kind: "method", name: "snapshot", static: false, private: false, access: { has: obj => "snapshot" in obj, get: obj => obj.snapshot }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _graph_decorators, { kind: "method", name: "graph", static: false, private: false, access: { has: obj => "graph" in obj, get: obj => obj.graph }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _diff_decorators, { kind: "method", name: "diff", static: false, private: false, access: { has: obj => "diff" in obj, get: obj => obj.diff }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _switchBranch_decorators, { kind: "method", name: "switchBranch", static: false, private: false, access: { has: obj => "switchBranch" in obj, get: obj => obj.switchBranch }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _createBranch_decorators, { kind: "method", name: "createBranch", static: false, private: false, access: { has: obj => "createBranch" in obj, get: obj => obj.createBranch }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _mergeBranch_decorators, { kind: "method", name: "mergeBranch", static: false, private: false, access: { has: obj => "mergeBranch" in obj, get: obj => obj.mergeBranch }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _abortMerge_decorators, { kind: "method", name: "abortMerge", static: false, private: false, access: { has: obj => "abortMerge" in obj, get: obj => obj.abortMerge }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _stage_decorators, { kind: "method", name: "stage", static: false, private: false, access: { has: obj => "stage" in obj, get: obj => obj.stage }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _unstage_decorators, { kind: "method", name: "unstage", static: false, private: false, access: { has: obj => "unstage" in obj, get: obj => obj.unstage }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _discard_decorators, { kind: "method", name: "discard", static: false, private: false, access: { has: obj => "discard" in obj, get: obj => obj.discard }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _commit_decorators, { kind: "method", name: "commit", static: false, private: false, access: { has: obj => "commit" in obj, get: obj => obj.commit }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _fetch_decorators, { kind: "method", name: "fetch", static: false, private: false, access: { has: obj => "fetch" in obj, get: obj => obj.fetch }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _pull_decorators, { kind: "method", name: "pull", static: false, private: false, access: { has: obj => "pull" in obj, get: obj => obj.pull }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _push_decorators, { kind: "method", name: "push", static: false, private: false, access: { has: obj => "push" in obj, get: obj => obj.push }, metadata: _metadata }, null, _instanceExtraInitializers);
            __esDecorate(this, null, _publish_decorators, { kind: "method", name: "publish", static: false, private: false, access: { has: obj => "publish" in obj, get: obj => obj.publish }, metadata: _metadata }, null, _instanceExtraInitializers);
            if (_metadata) Object.defineProperty(this, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        static inject = ['workspaceRegistry'];
        constructor(ctx) {
            super(ctx, 'gitWorkflow');
            __runInitializers(this, _instanceExtraInitializers);
        }
        workspacePath(workspaceId) {
            const registry = this.ctx.workspaceRegistry;
            if (registry === undefined)
                throw new Error('Workspace registry is unavailable');
            const record = registry.list().find(candidate => String(candidate.id) === workspaceId);
            if (record === undefined)
                throw new Error('Workspace not found');
            return record.path;
        }
        snapshot(workspaceId, signal) {
            return readSnapshot(workspaceId, this.workspacePath(workspaceId), signal);
        }
        graph(workspaceId, request, signal) {
            return readGraph(workspaceId, this.workspacePath(workspaceId), request, signal);
        }
        diff(workspaceId, request, signal) {
            return readDiff(workspaceId, this.workspacePath(workspaceId), request, signal);
        }
        switchBranch(workspaceId, request) {
            return switchBranch(this.workspacePath(workspaceId), request);
        }
        createBranch(workspaceId, request) {
            return createBranch(this.workspacePath(workspaceId), request);
        }
        mergeBranch(workspaceId, request) {
            return mergeBranch(this.workspacePath(workspaceId), request);
        }
        abortMerge(workspaceId) {
            return abortMerge(this.workspacePath(workspaceId));
        }
        stage(workspaceId, request) {
            return stage(this.workspacePath(workspaceId), request);
        }
        unstage(workspaceId, request) {
            return unstage(this.workspacePath(workspaceId), request);
        }
        discard(workspaceId, request) {
            return discard(this.workspacePath(workspaceId), request);
        }
        commit(workspaceId, request) {
            return commit(this.workspacePath(workspaceId), request);
        }
        fetch(workspaceId) {
            return fetchAll(this.workspacePath(workspaceId));
        }
        pull(workspaceId) {
            return pull(this.workspacePath(workspaceId));
        }
        push(workspaceId) {
            return push(this.workspacePath(workspaceId));
        }
        publish(workspaceId, request) {
            return publish(this.workspacePath(workspaceId), request);
        }
    };
})();
export { GitWorkflowService };
export default GitWorkflowService;
//# sourceMappingURL=index.js.map