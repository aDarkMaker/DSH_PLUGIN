const WEB_HOSTS = new Set([
    'github.com',
    'gitlab.com',
    'gitee.com',
    'bitbucket.org',
]);
const SCP_LIKE = /^([A-Za-z0-9._-]+)@([A-Za-z0-9.-]+):([^\s]+)$/;
function decodeLastSegment(path) {
    const raw = path.split('/').filter(Boolean).at(-1);
    if (raw === undefined)
        return undefined;
    let decoded = raw;
    try {
        decoded = decodeURIComponent(raw);
    }
    catch {
        decoded = raw;
    }
    const name = decoded.replace(/\.git$/u, '').trim();
    return name === '' ? undefined : name;
}
function fromScpLike(input) {
    const match = SCP_LIKE.exec(input);
    if (match === null)
        return undefined;
    const [, user, host, remotePath] = match;
    if (user === undefined || host === undefined || remotePath === undefined)
        return { ok: false, reason: 'Unrecognized repository address.' };
    if (host.startsWith('.') || host.startsWith('-') || remotePath.startsWith('-') || remotePath.includes('\0')) {
        return { ok: false, reason: 'The repository address contains an unsafe host or path.' };
    }
    const suggestedName = decodeLastSegment(remotePath);
    if (suggestedName === undefined)
        return { ok: false, reason: 'The repository address has no repository name.' };
    return { ok: true, url: `${user}@${host}:${remotePath}`, suggestedName };
}
function normalizeWebPage(url, host) {
    if (!WEB_HOSTS.has(host))
        return undefined;
    const segments = url.pathname.split('/').filter(Boolean).map((segment) => {
        try {
            return decodeURIComponent(segment);
        }
        catch {
            return segment;
        }
    });
    if (segments.length < 2)
        return { ok: false, reason: 'A repository link needs an owner and a repository.' };
    let repoPath;
    if (host === 'gitlab.com') {
        const marker = segments.indexOf('-');
        repoPath = marker === -1 ? segments : segments.slice(0, marker);
    }
    else {
        repoPath = segments.slice(0, 2);
    }
    if (repoPath.length < 2 || repoPath.some(segment => segment.startsWith('-') || segment === '')) {
        return { ok: false, reason: 'The repository link does not name a repository.' };
    }
    const suggestedName = repoPath.at(-1)?.replace(/\.git$/u, '').trim();
    if (suggestedName === undefined || suggestedName === '')
        return { ok: false, reason: 'The repository link has no repository name.' };
    return {
        ok: true,
        url: `${url.protocol}//${url.host}/${repoPath.map(encodeURIComponent).join('/')}`,
        suggestedName,
    };
}
export function normalizeRepositoryUrl(input) {
    const trimmed = input.trim();
    if (trimmed === '' || /[\u0000-\u001f\u007f\s]/u.test(trimmed)) {
        return { ok: false, reason: 'Enter one repository address without whitespace or control characters.' };
    }
    if (trimmed.startsWith('-'))
        return { ok: false, reason: 'The repository address cannot start with a dash.' };
    const scp = fromScpLike(trimmed);
    if (scp !== undefined)
        return scp;
    let parsed;
    try {
        parsed = new URL(trimmed);
    }
    catch {
        return { ok: false, reason: 'Enter an HTTPS, SSH, or git@host:path repository address.' };
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'ssh:') {
        return { ok: false, reason: 'Only HTTPS and SSH repository addresses are supported.' };
    }
    if (parsed.password !== '')
        return { ok: false, reason: 'Repository addresses cannot contain passwords or tokens.' };
    if (parsed.protocol === 'https:' && parsed.username !== '') {
        return { ok: false, reason: 'HTTPS repository addresses cannot contain usernames or tokens.' };
    }
    const host = parsed.hostname.replace(/^www\./u, '').toLowerCase();
    if (host === '' || host.startsWith('.') || host.startsWith('-'))
        return { ok: false, reason: 'The repository host is invalid.' };
    const web = normalizeWebPage(parsed, host);
    if (web !== undefined)
        return web;
    if (parsed.search !== '' || parsed.hash !== '') {
        return { ok: false, reason: 'Remove the query or fragment from this repository address.' };
    }
    const suggestedName = decodeLastSegment(parsed.pathname);
    if (suggestedName === undefined)
        return { ok: false, reason: 'The repository address has no repository name.' };
    return { ok: true, url: parsed.href, suggestedName };
}
export function validateDirectoryName(input) {
    const name = input.trim();
    if (name === '' || name.length > 96)
        return 'Use a folder name between 1 and 96 characters.';
    if (name === '.' || name === '..')
        return 'That folder name is reserved.';
    if (/[\u0000-\u001f\u007f/\\<>:"|?*]/u.test(name))
        return 'The folder name contains characters that are not allowed in a folder name.';
    if (/[. ]$/u.test(name))
        return 'The folder name cannot end with a dot or a space.';
    return undefined;
}
//# sourceMappingURL=repository-url.js.map