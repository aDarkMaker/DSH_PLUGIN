var __rewriteRelativeImportExtension = (this && this.__rewriteRelativeImportExtension) || function (path, preserveJsx) {
    if (typeof path === "string" && /^\.\.?\//.test(path)) {
        return path.replace(/\.(tsx)$|((?:\.d)?)((?:\.[^./]+?)?)\.([cm]?)ts$/i, function (m, tsx, d, ext, cm) {
            return tsx ? preserveJsx ? ".jsx" : ".js" : d && (!ext || !cm) ? m : (d + ext + "." + cm.toLowerCase() + "js");
        });
    }
    return path;
};
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rename as renamePath, rm, stat as statPath } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, resolve as resolvePath, win32 } from 'node:path';
import { listLocalListeningPorts } from "./local-ports.js";
const MAX_TEXT_BYTES = 1_048_576;
const MAX_INDEX_FILES = 4000;
const MAX_INDEX_DEPTH = 12;
const INDEX_SKIP = new Set([
    '.git', 'node_modules', '.DS_Store', '.next', '.nuxt', '.turbo', '.cache', 'build', 'dist', 'coverage',
]);
const MAX_ASSET_BYTES = 4 * 1024 * 1024;
const ASSET_MIME = {
    '.avif': 'image/avif',
    '.bmp': 'image/bmp',
    '.gif': 'image/gif',
    '.ico': 'image/x-icon',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
};
const FRAMEWORK_DEPENDENCIES = [
    { id: 'next', label: 'Next.js', dependency: 'next' },
    { id: 'nuxt', label: 'Nuxt', dependency: 'nuxt' },
    { id: 'astro', label: 'Astro', dependency: 'astro' },
    { id: 'svelte', label: 'Svelte', dependency: 'svelte' },
    { id: 'vue', label: 'Vue', dependency: 'vue' },
    { id: 'react', label: 'React', dependency: 'react' },
    { id: 'vite', label: 'Vite', dependency: 'vite' },
    { id: 'express', label: 'Express', dependency: 'express' },
    { id: 'fastify', label: 'Fastify', dependency: 'fastify' },
    { id: 'tailwindcss', label: 'Tailwind CSS', dependency: 'tailwindcss' },
];
async function readOptional(root, ...parts) {
    try {
        return await readFile(join(root, ...parts), 'utf8');
    }
    catch {
        return undefined;
    }
}
function versionLine(output, pattern) {
    const match = output.match(pattern);
    return match?.[1];
}
function probeVersion(command, args, pattern) {
    return new Promise(resolve => {
        let output = '';
        let settled = false;
        const finish = (value) => {
            if (settled)
                return;
            settled = true;
            clearTimeout(timer);
            resolve(value);
        };
        const child = spawn(command, [...args], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
        const timer = setTimeout(() => { child.kill(); finish(undefined); }, 1500);
        child.stdout?.setEncoding('utf8');
        child.stdout?.on('data', (chunk) => { output += chunk; });
        child.on('error', () => finish(undefined));
        child.on('close', code => { finish(code === 0 ? versionLine(output.trim(), pattern) : undefined); });
    });
}
function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
export function parseTypecheckOutput(output, root) {
    const diagnostics = [];
    let errors = 0;
    let warnings = 0;
    for (const value of output.split(/\r?\n/)) {
        const match = /^(.+?)\((\d+),(\d+)\): (error|warning) (TS\d+): (.*)$/.exec(value.trim());
        if (match === null)
            continue;
        const file = match[1];
        const windowsAbsolute = /^[A-Za-z]:[\\/]/.test(file) || file.startsWith('\\\\');
        const normalized = windowsAbsolute
            ? win32.relative(root, file).replaceAll('\\', '/')
            : isAbsolute(file)
                ? relative(root, file).replaceAll('\\', '/')
                : file.replaceAll('\\', '/');
        if ((windowsAbsolute || isAbsolute(file))
            && (normalized.startsWith('../') || normalized === '..' || win32.isAbsolute(normalized)))
            continue;
        if (match[4] === 'error')
            errors += 1;
        else
            warnings += 1;
        if (diagnostics.length < 200) {
            diagnostics.push({
                path: normalized.replace(/^\.\//, ''),
                line: Number(match[2]),
                column: Number(match[3]),
                code: match[5],
                message: match[6],
            });
        }
    }
    return { errors, warnings, diagnostics };
}
class IdeFailure extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
    }
}
function failure(code, message) {
    return { ok: false, error: { code, message } };
}
function mapError(error) {
    if (error instanceof IdeFailure)
        return error;
    const code = typeof error === 'object' && error !== null && 'code' in error
        ? String(error.code)
        : '';
    const message = error instanceof Error ? error.message : 'Unknown filesystem error';
    switch (code) {
        case 'FS_NOT_FOUND': return new IdeFailure('NOT_FOUND', message);
        case 'FS_NOT_TEXT': return new IdeFailure('IO_ERROR', message);
        case 'FS_NOT_REGULAR_FILE': return new IdeFailure('NOT_A_FILE', message);
        case 'FS_NOT_DIRECTORY': return new IdeFailure('NOT_A_DIRECTORY', message);
        case 'FS_STALE_VERSION': return new IdeFailure('STALE_VERSION', message);
        case 'FS_NOT_OBSERVED': return new IdeFailure('ALREADY_EXISTS', message);
        case 'FS_PERMISSION_DENIED':
        case 'FS_SANDBOX_DENIED': return new IdeFailure('PERMISSION_DENIED', message);
        case 'FS_TOO_LARGE': return new IdeFailure('FILE_TOO_LARGE', message);
        case 'FS_ABORTED': return new IdeFailure('ABORTED', message);
        case 'ENOENT': return new IdeFailure('NOT_FOUND', message);
        case 'EEXIST': return new IdeFailure('ALREADY_EXISTS', message);
        case 'EACCES':
        case 'EPERM': return new IdeFailure('PERMISSION_DENIED', message);
        case 'EISDIR': return new IdeFailure('NOT_A_FILE', message);
        case 'ENOTDIR': return new IdeFailure('NOT_A_DIRECTORY', message);
        default: return new IdeFailure('IO_ERROR', message);
    }
}
function comparable(value) {
    const normalized = value.replaceAll('\\', '/');
    const trimmed = normalized.length > 1 ? normalized.replace(/\/+$/, '') : normalized;
    return /^[A-Za-z]:\//.test(trimmed) ? trimmed.toLowerCase() : trimmed;
}
function within(root, candidate) {
    if (root === '/')
        return candidate.startsWith('/') && !candidate.startsWith('//');
    return candidate === root || candidate.startsWith(`${root}/`);
}
function normalizeRelative(input) {
    if (typeof input !== 'string' || input.length > 8192 || input.includes('\0')) {
        throw new IdeFailure('BAD_PATH', 'The path is invalid.');
    }
    if (input.startsWith('/') || input.startsWith('\\') || /^[A-Za-z]:/.test(input)) {
        throw new IdeFailure('BAD_PATH', 'Absolute paths are not allowed.');
    }
    const parts = [];
    for (const part of input.replaceAll('\\', '/').split('/')) {
        if (part === '' || part === '.')
            continue;
        if (part === '..')
            throw new IdeFailure('BAD_PATH', 'Parent traversal is not allowed.');
        parts.push(part);
    }
    return parts.join('/');
}
function joinRoot(root, relative) {
    if (relative === '')
        return root;
    return `${root.endsWith('/') || root.endsWith('\\') ? root : `${root}/`}${relative}`;
}
function lineEnding(content) {
    const crlf = (content.match(/\r\n/g) ?? []).length;
    const lf = (content.replaceAll('\r\n', '').match(/\n/g) ?? []).length;
    if (crlf === 0 && lf === 0)
        return content.includes('\r') ? 'lf' : 'none';
    return crlf > 0 && lf === 0 ? 'crlf' : 'lf';
}
function normalizedEol(content, eol) {
    const lf = content.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
    return eol === 'crlf' ? lf.replaceAll('\n', '\r\n') : lf;
}
function byteLength(content) {
    return new TextEncoder().encode(content).byteLength;
}
export class IdeFiles {
    ctx;
    execHosts;
    execFilesConstructor;
    environmentCache = new Map();
    constructor(ctx) {
        this.ctx = ctx;
        ctx.inject(['execHosts'], (scope) => {
            this.execHosts = scope.execHosts;
            scope.effect(() => () => { this.execHosts = undefined; }, 'ide: exec-hosts');
        });
    }
    async target(sessionId) {
        try {
            const access = await this.access(sessionId);
            return {
                ok: true,
                value: {
                    sessionId,
                    root: access.root,
                    hostId: access.hostId,
                    hostLabel: access.hostLabel,
                    remote: access.remote,
                },
            };
        }
        catch (error) {
            return this.failure(error);
        }
    }
    async list(sessionId, path, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            const relative = normalizeRelative(path);
            const target = await this.resolve(access, relative, signal);
            const info = await access.ops.stat(target, signal);
            if (info === undefined)
                throw new IdeFailure('NOT_FOUND', 'The directory no longer exists.');
            if (info.type !== 'directory')
                throw new IdeFailure('NOT_A_DIRECTORY', 'The selected path is not a directory.');
            const entries = await access.ops.listDir(target, signal);
            const result = [];
            for (const entry of entries) {
                if (entry.name === '.git')
                    continue;
                result.push({
                    name: entry.name,
                    path: relative === '' ? entry.name : `${relative}/${entry.name}`,
                    kind: entry.type,
                    ...(entry.size === undefined ? {} : { size: entry.size }),
                });
            }
            result.sort((left, right) => {
                if (left.kind !== right.kind) {
                    if (left.kind === 'directory')
                        return -1;
                    if (right.kind === 'directory')
                        return 1;
                }
                return left.name.localeCompare(right.name);
            });
            return result;
        });
    }
    async read(sessionId, path, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            const relative = normalizeRelative(path);
            if (relative === '')
                throw new IdeFailure('NOT_A_FILE', 'The workspace root is not a file.');
            const target = await this.resolve(access, relative, signal);
            const info = await access.ops.stat(target, signal);
            if (info === undefined)
                throw new IdeFailure('NOT_FOUND', 'The file no longer exists.');
            if (info.type !== 'file')
                throw new IdeFailure('NOT_A_FILE', 'The selected path is not a file.');
            if (info.size !== undefined && info.size > MAX_TEXT_BYTES) {
                return { kind: 'too-large', path: relative, ...(info.size === undefined ? {} : { size: info.size }) };
            }
            let content;
            try {
                content = await access.ops.readText(target, signal);
            }
            catch (error) {
                const mapped = mapError(error);
                if (mapped.code === 'FILE_TOO_LARGE')
                    return { kind: 'too-large', path: relative };
                if (/FS_NOT_TEXT/i.test(String(error?.code))) {
                    return { kind: 'binary', path: relative, ...(info.size === undefined ? {} : { size: info.size }) };
                }
                throw error;
            }
            return {
                kind: 'text',
                path: relative,
                content,
                version: String(info.version),
                size: info.size ?? byteLength(content),
                eol: lineEnding(content),
            };
        });
    }
    async write(sessionId, request, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            const relative = normalizeRelative(request.path);
            if (relative === '')
                throw new IdeFailure('NOT_A_FILE', 'The workspace root is not a file.');
            const target = await this.resolve(access, relative, signal);
            const content = normalizedEol(request.content, request.eol);
            const expected = request.force === true
                ? undefined
                : request.version === null
                    ? { kind: 'createIfAbsent' }
                    : { kind: 'replaceIfVersion', version: request.version };
            const outcome = await access.ops.writeText(target, content, expected, signal, this.policy(access));
            return { path: relative, version: String(outcome.version), size: byteLength(content) };
        });
    }
    async rename(sessionId, request, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            const from = normalizeRelative(request.from);
            const to = normalizeRelative(request.to);
            if (from === '' || to === '')
                throw new IdeFailure('BAD_PATH', 'A file path is required.');
            const source = await this.resolve(access, from, signal);
            const destination = await this.resolve(access, to, signal);
            const moved = await access.ops.moveFile(source, destination, {
                ...(request.version === undefined || request.version === '' ? {} : { expectedSource: { version: request.version } }),
                expectedDestination: { kind: 'createIfAbsent' },
            }, signal, this.policy(access));
            if (!moved.sourceDeleted)
                throw new IdeFailure('IO_ERROR', 'The renamed file was published, but its source could not be removed.');
            const info = await access.ops.stat(destination, signal);
            return {
                path: to,
                version: String(moved.destination.version),
                size: info?.size ?? 0,
            };
        });
    }
    async remove(sessionId, request, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            const relative = normalizeRelative(request.path);
            if (relative === '')
                throw new IdeFailure('NOT_A_FILE', 'The workspace root cannot be deleted.');
            const target = await this.resolve(access, relative, signal);
            const expected = request.version === undefined || request.version === '' ? undefined : { version: request.version };
            await access.ops.deleteFile(target, expected, signal, this.policy(access));
            return { path: relative };
        });
    }
    async createDirectory(sessionId, request, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            const relative = normalizeRelative(request.path);
            if (relative === '')
                throw new IdeFailure('BAD_PATH', 'A folder path is required.');
            if (access.remote)
                throw new IdeFailure('HOST_UNAVAILABLE', 'Creating folders is not supported on remote execution hosts.');
            const target = await this.resolve(access, relative, signal);
            if (await access.ops.stat(target, signal) !== undefined) {
                throw new IdeFailure('ALREADY_EXISTS', 'A file or folder with this name already exists.');
            }
            await mkdir(access.ops.processPath(target), { recursive: true });
            return { path: relative };
        });
    }
    async renameDirectory(sessionId, request, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            const from = normalizeRelative(request.from);
            const to = normalizeRelative(request.to);
            if (from === '' || to === '')
                throw new IdeFailure('BAD_PATH', 'A folder path is required.');
            if (to === from || to.startsWith(`${from}/`))
                throw new IdeFailure('BAD_PATH', 'A folder cannot be moved inside itself.');
            if (access.remote)
                throw new IdeFailure('HOST_UNAVAILABLE', 'Renaming folders is not supported on remote execution hosts.');
            const source = await this.resolve(access, from, signal);
            const info = await access.ops.stat(source, signal);
            if (info === undefined)
                throw new IdeFailure('NOT_FOUND', 'The folder no longer exists.');
            if (info.type !== 'directory')
                throw new IdeFailure('NOT_A_DIRECTORY', 'The selected path is not a folder.');
            const destination = await this.resolve(access, to, signal);
            if (await access.ops.stat(destination, signal) !== undefined) {
                throw new IdeFailure('ALREADY_EXISTS', 'A file or folder with this name already exists.');
            }
            await renamePath(access.ops.processPath(source), access.ops.processPath(destination));
            return { path: to };
        });
    }
    async removeDirectory(sessionId, request, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            const relative = normalizeRelative(request.path);
            if (relative === '')
                throw new IdeFailure('BAD_PATH', 'The workspace root cannot be deleted.');
            if (access.remote)
                throw new IdeFailure('HOST_UNAVAILABLE', 'Deleting folders is not supported on remote execution hosts.');
            const target = await this.resolve(access, relative, signal);
            const info = await access.ops.stat(target, signal);
            if (info === undefined)
                throw new IdeFailure('NOT_FOUND', 'The folder no longer exists.');
            if (info.type !== 'directory')
                throw new IdeFailure('NOT_A_DIRECTORY', 'The selected path is not a folder.');
            await rm(access.ops.processPath(target), { recursive: true, force: false });
            return { path: relative };
        });
    }
    async importExternal(sessionId, request, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            if (access.remote)
                throw new IdeFailure('HOST_UNAVAILABLE', 'Importing files into remote workspaces is not supported.');
            const directory = normalizeRelative(request.directory);
            const targetDirectory = await this.resolve(access, directory, signal);
            const directoryInfo = await access.ops.stat(targetDirectory, signal);
            if (directoryInfo === undefined)
                throw new IdeFailure('NOT_FOUND', 'The destination folder no longer exists.');
            if (directoryInfo.type !== 'directory')
                throw new IdeFailure('NOT_A_DIRECTORY', 'The drop target is not a folder.');
            const paths = Array.isArray(request.paths) ? request.paths : [];
            if (paths.length === 0)
                throw new IdeFailure('BAD_PATH', 'No files or folders were dropped.');
            if (paths.length > 200)
                throw new IdeFailure('BAD_PATH', 'Too many items were dropped at once.');
            const names = new Set();
            const planned = [];
            for (const raw of paths) {
                if (typeof raw !== 'string' || raw.length > 8192 || raw.includes('\0') || !isAbsolute(raw)) {
                    throw new IdeFailure('BAD_PATH', 'The dropped path is invalid.');
                }
                const source = resolvePath(raw);
                let sourceInfo;
                try {
                    sourceInfo = await statPath(source);
                }
                catch (error) {
                    throw mapError(error);
                }
                if (!sourceInfo.isFile() && !sourceInfo.isDirectory()) {
                    throw new IdeFailure('BAD_PATH', 'Only files and folders can be imported.');
                }
                const name = basename(source);
                if (name === '' || name === '.' || name === '..')
                    throw new IdeFailure('BAD_PATH', 'The dropped item has no valid name.');
                const nameKey = process.platform === 'linux' ? name.normalize('NFC') : name.normalize('NFC').toLowerCase();
                if (names.has(nameKey))
                    throw new IdeFailure('ALREADY_EXISTS', `Two dropped items share the name "${name}".`);
                names.add(nameKey);
                const relativePath = directory === '' ? name : `${directory}/${name}`;
                const destinationTarget = await this.resolve(access, relativePath, signal);
                if (await access.ops.stat(destinationTarget, signal) !== undefined) {
                    throw new IdeFailure('ALREADY_EXISTS', `A file or folder with this name already exists: ${relativePath}`);
                }
                const destination = access.ops.processPath(destinationTarget);
                const sourceKey = comparable(source);
                const destinationKey = comparable(destination);
                if (sourceInfo.isDirectory() && destinationKey.startsWith(`${sourceKey}/`)) {
                    throw new IdeFailure('BAD_PATH', 'A folder cannot be copied into itself.');
                }
                planned.push({ source, destination, relative: relativePath, directory: sourceInfo.isDirectory() });
            }
            const imported = [];
            for (const item of planned) {
                if (signal.aborted)
                    throw new IdeFailure('ABORTED', 'The request was cancelled.');
                await cp(item.source, item.destination, {
                    recursive: item.directory,
                    force: false,
                    errorOnExist: true,
                    dereference: false,
                    preserveTimestamps: true,
                });
                imported.push(item.relative);
            }
            return { paths: imported };
        });
    }
    async reveal(sessionId, request, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            const relative = normalizeRelative(request.path);
            if (access.remote)
                throw new IdeFailure('HOST_UNAVAILABLE', 'Revealing files is not supported on remote execution hosts.');
            const target = await this.resolve(access, relative, signal);
            if (await access.ops.stat(target, signal) === undefined)
                throw new IdeFailure('NOT_FOUND', 'The path no longer exists.');
            const absolute = access.ops.processPath(target);
            const command = process.platform === 'darwin'
                ? { file: '/usr/bin/open', args: ['-R', absolute] }
                : process.platform === 'win32'
                    ? { file: 'explorer.exe', args: [`/select,${absolute}`] }
                    : { file: 'xdg-open', args: [dirname(absolute)] };
            const child = spawn(command.file, command.args, { detached: true, stdio: 'ignore' });
            await new Promise((resolve, reject) => {
                child.once('spawn', resolve);
                child.once('error', reject);
            });
            child.unref();
            return { path: relative };
        });
    }
    async ports(sessionId, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            if (access.remote)
                throw new IdeFailure('HOST_UNAVAILABLE', 'Port listing is not supported on remote execution hosts.');
            return await listLocalListeningPorts(access.root, signal);
        });
    }
    async files(sessionId, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            const paths = [];
            let truncated = false;
            const queue = [
                { target: access.rootTarget, path: '', depth: 0 },
            ];
            while (queue.length > 0) {
                if (signal.aborted)
                    throw new IdeFailure('ABORTED', 'The request was cancelled.');
                const current = queue.shift();
                if (current.depth > MAX_INDEX_DEPTH) {
                    truncated = true;
                    continue;
                }
                let entries;
                try {
                    entries = await access.ops.listDir(current.target, signal);
                }
                catch (error) {
                    if (current.depth === 0)
                        throw error;
                    continue;
                }
                for (const entry of entries) {
                    if (INDEX_SKIP.has(entry.name))
                        continue;
                    const relative = current.path === '' ? entry.name : `${current.path}/${entry.name}`;
                    if (entry.type === 'directory') {
                        queue.push({ target: entry.target, path: relative, depth: current.depth + 1 });
                    }
                    else if (entry.type === 'file') {
                        paths.push(relative);
                        if (paths.length >= MAX_INDEX_FILES) {
                            truncated = true;
                            break;
                        }
                    }
                }
                if (truncated)
                    break;
            }
            paths.sort((left, right) => left.localeCompare(right));
            return { paths, truncated };
        });
    }
    async search(sessionId, request, signal) {
        return this.run(async () => {
            const started = Date.now();
            const query = request.query;
            if (query === '')
                throw new IdeFailure('IO_ERROR', 'Search query is empty.');
            const source = request.regex === true ? query : escapeRegExp(query);
            const wrapped = request.wholeWord === true ? `\\b(?:${source})\\b` : source;
            let pattern;
            try {
                pattern = new RegExp(wrapped, request.caseSensitive === true ? 'g' : 'gi');
            }
            catch (error) {
                throw new IdeFailure('IO_ERROR', `Invalid regular expression: ${error instanceof Error ? error.message : 'unknown error'}`);
            }
            const listed = await this.files(sessionId, signal);
            if (!listed.ok)
                throw new IdeFailure(listed.error.code, listed.error.message);
            const access = await this.access(sessionId);
            const limit = Math.max(1, Math.min(1000, Math.floor(request.limit ?? 200)));
            const matches = [];
            let truncated = false;
            let filesScanned = 0;
            let next = 0;
            const scan = async (path) => {
                let text;
                try {
                    const target = await this.resolve(access, path, signal);
                    const info = await access.ops.stat(target, signal);
                    if (info === undefined || info.type !== 'file' || (info.size ?? 0) > MAX_TEXT_BYTES)
                        return;
                    text = await access.ops.readText(target, signal);
                    if (text.includes('\0'))
                        return;
                }
                catch (error) {
                    if (signal.aborted)
                        throw new IdeFailure('ABORTED', 'The search was cancelled.');
                    if (error instanceof IdeFailure)
                        throw error;
                    return;
                }
                finally {
                    filesScanned += 1;
                }
                const lines = text.split('\n');
                for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
                    if (matches.length >= limit) {
                        truncated = true;
                        return;
                    }
                    const raw = lines[lineIndex].replace(/\r$/, '');
                    pattern.lastIndex = 0;
                    let firstColumn = 0;
                    const allRanges = [];
                    let match;
                    while ((match = pattern.exec(raw)) !== null) {
                        if (match[0].length === 0) {
                            pattern.lastIndex += 1;
                            continue;
                        }
                        if (firstColumn === 0)
                            firstColumn = match.index + 1;
                        allRanges.push({ start: match.index, end: match.index + match[0].length });
                        if (pattern.lastIndex >= raw.length)
                            break;
                    }
                    if (allRanges.length === 0)
                        continue;
                    const leading = raw.length - raw.trimStart().length;
                    const preview = raw.slice(leading).trimEnd().slice(0, 400);
                    const ranges = allRanges
                        .map(range => ({ start: range.start - leading, end: range.end - leading }))
                        .filter(range => range.start >= 0 && range.start < preview.length)
                        .map(range => ({ start: range.start, end: Math.min(range.end, preview.length) }));
                    if (ranges.length === 0)
                        continue;
                    matches.push({ path, line: lineIndex + 1, column: firstColumn, preview, ranges });
                }
            };
            await Promise.all(Array.from({ length: 6 }, async () => {
                while (next < listed.value.paths.length && !truncated) {
                    if (signal.aborted)
                        throw new IdeFailure('ABORTED', 'The search was cancelled.');
                    if (matches.length >= limit) {
                        truncated = true;
                        return;
                    }
                    const path = listed.value.paths[next];
                    next += 1;
                    if (path !== undefined)
                        await scan(path);
                }
            }));
            matches.sort((left, right) => left.path.localeCompare(right.path) || left.line - right.line || left.column - right.column);
            if (matches.length > limit) {
                matches.length = limit;
                truncated = true;
            }
            return { matches, truncated, filesScanned, durationMs: Date.now() - started };
        });
    }
    async asset(sessionId, path, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            if (access.remote)
                throw new IdeFailure('HOST_UNAVAILABLE', 'Image previews are unavailable for remote workspaces.');
            const relative = normalizeRelative(path);
            const mime = ASSET_MIME[extname(relative).toLowerCase()];
            if (mime === undefined)
                throw new IdeFailure('IO_ERROR', 'This file type cannot be previewed.');
            const target = await this.resolve(access, relative, signal);
            const info = await access.ops.stat(target, signal);
            if (info === undefined)
                throw new IdeFailure('NOT_FOUND', 'The image no longer exists.');
            if (info.type !== 'file')
                throw new IdeFailure('NOT_A_FILE', 'The selected path is not a file.');
            if ((info.size ?? 0) > MAX_ASSET_BYTES)
                throw new IdeFailure('FILE_TOO_LARGE', 'The image is too large to preview.');
            const bytes = await readFile(access.ops.processPath(target), { signal });
            if (bytes.byteLength > MAX_ASSET_BYTES)
                throw new IdeFailure('FILE_TOO_LARGE', 'The image is too large to preview.');
            return { path: relative, mime, base64: bytes.toString('base64'), size: bytes.byteLength };
        });
    }
    async environment(sessionId, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            if (access.remote)
                throw new IdeFailure('HOST_UNAVAILABLE', 'Environment probes are unavailable for remote workspaces.');
            if (signal.aborted)
                throw new IdeFailure('ABORTED', 'The environment request was cancelled.');
            const cached = this.environmentCache.get(access.root);
            if (cached !== undefined && Date.now() - cached.at < 15_000)
                return cached.value;
            const root = access.root;
            const packageText = await readOptional(root, 'package.json');
            let manifest;
            if (packageText !== undefined) {
                try {
                    manifest = JSON.parse(packageText);
                }
                catch { }
            }
            const dependencies = {
                ...manifest?.devDependencies,
                ...manifest?.peerDependencies,
                ...manifest?.dependencies,
            };
            const frameworks = FRAMEWORK_DEPENDENCIES.flatMap(item => {
                const declared = dependencies[item.dependency];
                if (declared === undefined)
                    return [];
                const version = declared.replace(/^[~^=v\s]+/, '').split(/\s/)[0];
                return [{ id: item.id, label: item.label, ...(version === '' ? {} : { version }) }];
            });
            let packageManager;
            if (manifest?.packageManager !== undefined) {
                const match = /^(.+?)@(.+)$/.exec(manifest.packageManager);
                if (match !== null)
                    packageManager = { name: match[1], version: match[2] };
            }
            if (packageManager === undefined) {
                const lockfiles = [
                    ['bun.lock', 'bun'], ['bun.lockb', 'bun'], ['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn'], ['package-lock.json', 'npm'],
                ];
                const found = lockfiles.find(([file]) => existsSync(join(root, file)));
                if (found !== undefined)
                    packageManager = { name: found[1] };
            }
            const runtimes = [];
            if (packageText !== undefined)
                runtimes.push({ id: 'node', label: 'Node', version: process.version.replace(/^v/, '') });
            const bunProject = packageManager?.name === 'bun' || existsSync(join(root, 'bun.lock')) || existsSync(join(root, 'bun.lockb'));
            const pythonProject = existsSync(join(root, 'pyproject.toml')) || existsSync(join(root, 'requirements.txt')) || existsSync(join(root, 'Pipfile'));
            const rustProject = existsSync(join(root, 'Cargo.toml'));
            const goProject = existsSync(join(root, 'go.mod'));
            const probes = await Promise.all([
                bunProject ? probeVersion('bun', ['--version'], /^v?(\S+)/m) : Promise.resolve(undefined),
                pythonProject
                    ? (process.platform === 'win32'
                        ? probeVersion('py', ['-3', '--version'], /Python\s+(\S+)/).then(found => found ?? probeVersion('python', ['--version'], /Python\s+(\S+)/))
                        : probeVersion('python3', ['--version'], /Python\s+(\S+)/).then(found => found ?? probeVersion('python', ['--version'], /Python\s+(\S+)/)))
                    : Promise.resolve(undefined),
                rustProject ? probeVersion('rustc', ['--version'], /rustc\s+(\S+)/) : Promise.resolve(undefined),
                goProject ? probeVersion('go', ['version'], /go(?: version )?go?(\S+)/) : Promise.resolve(undefined),
            ]);
            if (bunProject && probes[0] !== undefined)
                runtimes.push({ id: 'bun', label: 'Bun', version: probes[0] });
            if (pythonProject && probes[1] !== undefined)
                runtimes.push({ id: 'python', label: 'Python', version: probes[1] });
            if (rustProject && probes[2] !== undefined)
                runtimes.push({ id: 'rust', label: 'Rust', version: probes[2] });
            if (goProject && probes[3] !== undefined)
                runtimes.push({ id: 'go', label: 'Go', version: probes[3] });
            const head = await readOptional(root, '.git', 'HEAD');
            const gitBranch = head === undefined ? undefined : /^ref:\s*refs\/heads\/(.+)$/m.exec(head.trim())?.[1];
            let typescript;
            const localTs = await readOptional(root, 'node_modules', 'typescript', 'package.json');
            if (localTs !== undefined) {
                try {
                    const version = JSON.parse(localTs).version;
                    if (typeof version === 'string')
                        typescript = { version, source: 'local' };
                }
                catch { }
            }
            if (typescript === undefined && typeof dependencies.typescript === 'string') {
                typescript = { version: dependencies.typescript.replace(/^[~^=v\s]+/, ''), source: 'workspace' };
            }
            const value = {
                frameworks,
                runtimes,
                ...(packageManager === undefined ? {} : { packageManager }),
                ...(gitBranch === undefined ? {} : { gitBranch }),
                ...(typescript === undefined ? {} : { typescript }),
            };
            this.environmentCache.set(root, { at: Date.now(), value });
            return value;
        });
    }
    async typecheck(sessionId, signal) {
        return this.run(async () => {
            const access = await this.access(sessionId);
            if (access.remote)
                throw new IdeFailure('HOST_UNAVAILABLE', 'TypeScript checks are unavailable for remote workspaces.');
            const root = access.root;
            const unavailable = (message) => ({
                state: 'unavailable', errors: 0, warnings: 0, diagnostics: [], durationMs: 0, message,
            });
            const tscPath = join(root, 'node_modules', 'typescript', 'lib', 'tsc.js');
            const tsconfig = join(root, 'tsconfig.json');
            if (!existsSync(tscPath))
                return unavailable('TypeScript is not installed in this workspace.');
            if (!existsSync(tsconfig))
                return unavailable('No tsconfig.json found at the workspace root.');
            const started = Date.now();
            return await new Promise((resolve, reject) => {
                let output = '';
                let timedOut = false;
                let settled = false;
                const child = spawn(process.execPath, [tscPath, '--noEmit', '--pretty', 'false', '-p', tsconfig], {
                    cwd: root,
                    windowsHide: true,
                    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
                    stdio: ['ignore', 'pipe', 'pipe'],
                    ...(signal === undefined ? {} : { signal }),
                });
                const timer = setTimeout(() => {
                    timedOut = true;
                    child.kill();
                }, 30_000);
                const append = (chunk) => {
                    if (output.length < 512 * 1024)
                        output += chunk;
                };
                child.stdout?.setEncoding('utf8');
                child.stderr?.setEncoding('utf8');
                child.stdout?.on('data', append);
                child.stderr?.on('data', append);
                const finish = () => {
                    if (settled)
                        return;
                    settled = true;
                    clearTimeout(timer);
                };
                child.on('error', error => {
                    finish();
                    if (signal.aborted)
                        reject(new IdeFailure('ABORTED', 'The TypeScript check was cancelled.'));
                    else
                        resolve(unavailable(error.message));
                });
                child.on('close', code => {
                    finish();
                    if (signal.aborted) {
                        reject(new IdeFailure('ABORTED', 'The TypeScript check was cancelled.'));
                        return;
                    }
                    const parsed = parseTypecheckOutput(output, root);
                    if (timedOut) {
                        resolve({
                            state: 'timed-out', errors: parsed.errors, warnings: parsed.warnings, diagnostics: parsed.diagnostics,
                            durationMs: Date.now() - started, message: 'TypeScript check timed out after 30 seconds.',
                        });
                        return;
                    }
                    if (parsed.errors === 0 && parsed.warnings === 0 && code !== 0) {
                        resolve(unavailable('TypeScript exited with code ' + String(code) + '.'));
                        return;
                    }
                    resolve({
                        state: parsed.errors > 0 ? 'errors' : 'ok', errors: parsed.errors, warnings: parsed.warnings,
                        diagnostics: parsed.diagnostics, durationMs: Date.now() - started,
                    });
                });
            });
        });
    }
    async execFiles() {
        if (this.execFilesConstructor !== undefined)
            return this.execFilesConstructor;
        const specifier = '@deepseek-ai/dsh-fs-exec-host';
        const loaded = await import(__rewriteRelativeImportExtension(specifier));
        if (loaded.ExecHostFiles === undefined) {
            throw new IdeFailure('HOST_UNAVAILABLE', 'The execution-host file client is unavailable.');
        }
        this.execFilesConstructor = loaded.ExecHostFiles;
        return loaded.ExecHostFiles;
    }
    policy(access) {
        return { mode: 'workspace-write', workspaceRoot: access.root };
    }
    async access(sessionId) {
        const session = this.ctx.sessions.get(sessionId);
        if (session === undefined || session === null) {
            throw new IdeFailure('SESSION_NOT_FOUND', 'The session is not available.');
        }
        const host = this.ctx.workingDirectory.host(session);
        let ops;
        let root;
        let hostId = null;
        let hostLabel = 'Local';
        if (host === undefined) {
            ops = this.ctx.fs;
            root = this.ctx.workingDirectory.get(session);
        }
        else {
            if (this.execHosts === undefined) {
                throw new IdeFailure('HOST_UNAVAILABLE', 'The selected execution host is unavailable.');
            }
            const handle = this.execHosts.handle(host.id);
            const metadata = this.execHosts.get(handle);
            const ExecHostFiles = await this.execFiles();
            ops = new ExecHostFiles(this.execHosts).files(handle);
            root = host.cwd;
            hostId = host.id;
            hostLabel = metadata?.displayName ?? host.id;
        }
        if (typeof root !== 'string' || root === '')
            throw new IdeFailure('SESSION_NOT_FOUND', 'The session has no workspace.');
        const rootTarget = await ops.resolve(root, { cwd: root });
        return { ops, root, hostId, hostLabel, remote: host !== undefined, rootTarget, rootKey: comparable(ops.processPath(rootTarget)) };
    }
    async resolve(access, relative, signal) {
        const target = await access.ops.resolve(joinRoot(access.root, relative), { cwd: access.root, signal });
        const key = comparable(access.ops.processPath(target));
        if (!within(access.rootKey, key)) {
            throw new IdeFailure('OUTSIDE_WORKSPACE', 'The path resolves outside the workspace.');
        }
        return target;
    }
    async run(work) {
        try {
            return { ok: true, value: await work() };
        }
        catch (error) {
            return this.failure(error);
        }
    }
    failure(error) {
        const mapped = mapError(error);
        return failure(mapped.code, mapped.message);
    }
}
//# sourceMappingURL=ide-files.js.map