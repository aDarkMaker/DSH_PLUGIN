function statusKind(indexStatus, worktreeStatus, conflicted) {
    if (conflicted)
        return 'conflict';
    const code = `${indexStatus}${worktreeStatus}`;
    if (code.includes('R'))
        return 'renamed';
    if (code.includes('C'))
        return 'copied';
    if (code.includes('D'))
        return 'deleted';
    if (code.includes('A'))
        return 'added';
    if (code.includes('T'))
        return 'type-change';
    if (code === '??')
        return 'untracked';
    if (code === '!!')
        return 'unknown';
    return 'modified';
}
function change(indexStatus, worktreeStatus, path, options = {}) {
    const conflicted = options.conflicted === true;
    const untracked = options.untracked === true;
    return {
        path,
        ...(options.originalPath === undefined || options.originalPath === path ? {} : { originalPath: options.originalPath }),
        indexStatus,
        worktreeStatus,
        staged: !untracked && indexStatus !== '.' && indexStatus !== '?',
        unstaged: !conflicted && (untracked || worktreeStatus !== '.'),
        untracked,
        conflicted,
        kind: statusKind(indexStatus, worktreeStatus, conflicted),
    };
}
export function parseStatusV2(output) {
    let oid = null;
    let branch = null;
    let detached = false;
    let unborn = false;
    let upstream = null;
    let ahead = 0;
    let behind = 0;
    const changes = [];
    const entries = output.split('\0');
    for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        if (entry === undefined || entry === '')
            continue;
        if (entry.startsWith('# branch.oid ')) {
            const value = entry.slice('# branch.oid '.length).trim();
            if (value !== '(initial)')
                oid = value;
            else
                unborn = true;
            continue;
        }
        if (entry.startsWith('# branch.head ')) {
            const value = entry.slice('# branch.head '.length).trim();
            if (value === '(detached)')
                detached = true;
            else
                branch = value;
            continue;
        }
        if (entry.startsWith('# branch.upstream ')) {
            upstream = entry.slice('# branch.upstream '.length).trim() || null;
            continue;
        }
        if (entry.startsWith('# branch.ab ')) {
            const add = /\+(\d+)/.exec(entry);
            const sub = /-(\d+)/.exec(entry);
            ahead = add?.[1] === undefined ? 0 : Number(add[1]);
            behind = sub?.[1] === undefined ? 0 : Number(sub[1]);
            continue;
        }
        if (entry.startsWith('1 ')) {
            const fields = entry.split(' ');
            const indexStatus = fields[1]?.[0] ?? '.';
            const worktreeStatus = fields[1]?.[1] ?? '.';
            const path = fields.slice(8).join(' ');
            if (path !== '')
                changes.push(change(indexStatus, worktreeStatus, path));
            continue;
        }
        if (entry.startsWith('2 ')) {
            const fields = entry.split(' ');
            const indexStatus = fields[1]?.[0] ?? '.';
            const worktreeStatus = fields[1]?.[1] ?? '.';
            const path = fields.slice(9).join(' ');
            const originalPath = entries[index + 1];
            if (originalPath !== undefined)
                index += 1;
            if (path !== '')
                changes.push(change(indexStatus, worktreeStatus, path, { originalPath }));
            continue;
        }
        if (entry.startsWith('u ')) {
            const fields = entry.split(' ');
            const indexStatus = fields[1]?.[0] ?? 'U';
            const worktreeStatus = fields[1]?.[1] ?? 'U';
            const path = fields.slice(10).join(' ');
            if (path !== '')
                changes.push(change(indexStatus, worktreeStatus, path, { conflicted: true }));
            continue;
        }
        if (entry.startsWith('? ')) {
            const path = entry.slice(2);
            if (path !== '')
                changes.push(change('?', '?', path, { untracked: true }));
            continue;
        }
    }
    return {
        head: {
            branch,
            detached,
            unborn,
            oid,
            upstream,
            ahead,
            behind,
        },
        changes,
    };
}
function parseBranchFields(line) {
    const fields = line.split('\x1f');
    if (fields.length < 10)
        return undefined;
    return {
        ref: fields[0] ?? '',
        name: fields[1] ?? '',
        tip: fields[2] ?? '',
        head: fields[4] ?? '',
        upstream: fields[5] ?? '',
        track: fields[6] ?? '',
        authoredAt: fields[7] ?? '',
        author: fields[8] ?? '',
        subject: fields[9] ?? '',
    };
}
export function parseBranches(output, head) {
    const branches = [];
    for (const line of output.split('\n')) {
        if (line.trim() === '')
            continue;
        const fields = parseBranchFields(line);
        if (fields === undefined || fields.ref === '' || fields.name === '')
            continue;
        const remote = fields.ref.startsWith('refs/remotes/');
        if (remote && fields.ref.endsWith('/HEAD'))
            continue;
        const aheadMatch = /ahead (\d+)/.exec(fields.track);
        const behindMatch = /behind (\d+)/.exec(fields.track);
        branches.push({
            name: fields.name,
            ref: fields.ref,
            remote,
            current: fields.head === '*' && fields.name === head?.branch,
            upstream: fields.upstream === '' ? null : fields.upstream,
            ahead: aheadMatch?.[1] === undefined ? 0 : Number(aheadMatch[1]),
            behind: behindMatch?.[1] === undefined ? 0 : Number(behindMatch[1]),
            tip: fields.tip,
            tipShort: fields.tip.slice(0, 7),
            authoredAt: fields.authoredAt,
            author: fields.author,
            subject: fields.subject,
        });
    }
    const current = branches.find(branch => branch.current);
    if (current !== undefined && head !== undefined) {
        const position = branches.indexOf(current);
        branches.splice(position, 1, { ...current, upstream: head.upstream, ahead: head.ahead, behind: head.behind });
    }
    branches.sort((left, right) => {
        if (left.current !== right.current)
            return left.current ? -1 : 1;
        if (left.remote !== right.remote)
            return left.remote ? 1 : -1;
        return left.name.localeCompare(right.name);
    });
    return branches;
}
export function addUnbornBranch(branches, head) {
    if (head === undefined || !head.unborn || head.branch === null)
        return branches;
    if (branches.some(branch => branch.current))
        return branches;
    return [{
            name: head.branch,
            ref: `refs/heads/${head.branch}`,
            remote: false,
            current: true,
            upstream: null,
            ahead: 0,
            behind: 0,
            tip: '',
            tipShort: '',
            authoredAt: '',
            author: '',
            subject: '',
        }, ...branches];
}
export function parseGraph(output) {
    const commits = [];
    for (const line of output.split('\n')) {
        if (line.trim() === '')
            continue;
        const fields = line.split('\x1f');
        if (fields.length < 7)
            continue;
        const hash = fields[0] ?? '';
        if (hash === '')
            continue;
        commits.push({
            hash,
            shortHash: hash.slice(0, 7),
            parents: (fields[1] ?? '').split(' ').filter(parent => parent !== ''),
            author: fields[2] ?? '',
            authorEmail: fields[3] ?? '',
            authoredAt: fields[4] ?? '',
            subject: fields[5] ?? '',
            decorations: (fields[6] ?? '').split(', ').filter(label => label !== ''),
        });
    }
    return commits;
}
export function countDiffLines(text) {
    let additions = 0;
    let deletions = 0;
    for (const line of text.split('\n')) {
        if (line.startsWith('+') && !line.startsWith('+++'))
            additions += 1;
        else if (line.startsWith('-') && !line.startsWith('---'))
            deletions += 1;
    }
    return { additions, deletions };
}
//# sourceMappingURL=git-parsers.js.map