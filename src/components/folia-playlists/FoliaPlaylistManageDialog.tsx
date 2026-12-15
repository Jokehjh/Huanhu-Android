import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ListMusic, Pencil, Trash2, X } from 'lucide-react';
import ThemedDialog from '../shared/ThemedDialog';
import { SheetButton } from '../shared/Sheet';
import { deleteFoliaPlaylist, renameFoliaPlaylist } from '../../services/foliaPlaylist/foliaPlaylistService';
import { setStatusMessage } from '../../stores/useStatusMessageStore';
import type { FoliaPlaylistSummary } from '../../types/foliaPlaylist';

// src/components/folia-playlists/FoliaPlaylistManageDialog.tsx
// Folia 页右上角「管理歌单」画的东西：自己建的歌单，一条一张卡片——封面 + 名字 + 首数，
// 每张卡片右边各带自己的「改名」「删除」，删哪一张不用猜。
//
// 这一版修掉的问题：以前整行文字写死成白色，白天模式下白底白字，名字与首数全看不见，
// 只剩一颗红垃圾桶浮在那儿。现在颜色全部走 --st-* 令牌，白天夜晚都看得清；
// 删除前把封面、名字、首数一起摆出来，并且那一次确认只作用于这一张。
//
// 只列自己建的（转存来的有出处，删掉会把出处一起丢掉，留在它的集合页里处理）；
// 「我喜欢的音乐」是固定的那张，不列。一次只有一行在改名或等确认，不会同时铺开。

type Props = {
    isOpen: boolean;
    playlists: readonly FoliaPlaylistSummary[];
    isDaylight?: boolean;
    onClose: () => void;
};

type Editing = { id: string; value: string };
type Confirming = { id: string; name: string };

/** 没有封面时的兜底：用名字的第一个字，底色按 id 散开，几张歌单不会长得一模一样。 */
const FALLBACK_TINTS = [
    'from-sky-400/35 to-indigo-500/35',
    'from-rose-400/35 to-orange-400/35',
    'from-emerald-400/35 to-teal-500/35',
    'from-violet-400/35 to-fuchsia-500/35',
    'from-amber-400/35 to-rose-500/35',
];

const tintOf = (seed: string): string => {
    let hash = 0;
    for (let index = 0; index < seed.length; index += 1) hash = (hash * 31 + seed.charCodeAt(index)) % 9973;
    return FALLBACK_TINTS[hash % FALLBACK_TINTS.length];
};

const Cover: React.FC<{ playlist: FoliaPlaylistSummary; size?: number }> = ({ playlist, size = 44 }) => {
    const [broken, setBroken] = useState(false);
    const url = playlist.coverUrl && !broken ? playlist.coverUrl : '';
    return (
        <span
            aria-hidden
            style={{ width: size, height: size }}
            className="relative grid shrink-0 place-items-center overflow-hidden rounded-xl bg-[var(--st-fill2)]"
        >
            {url ? (
                <img
                    src={url}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={() => setBroken(true)}
                    className="h-full w-full object-cover"
                />
            ) : (
                <span className={`grid h-full w-full place-items-center bg-gradient-to-br ${tintOf(playlist.id)}`}>
                    {playlist.name.trim() ? (
                        <span className="text-[15px] font-semibold text-[color:var(--st-t1)]">
                            {Array.from(playlist.name.trim())[0]}
                        </span>
                    ) : (
                        <ListMusic size={16} className="text-[color:var(--st-t2)]" />
                    )}
                </span>
            )}
        </span>
    );
};

const FoliaPlaylistManageDialog: React.FC<Props> = ({ isOpen, playlists, isDaylight = false, onClose }) => {
    const { t } = useTranslation();
    const [editing, setEditing] = useState<Editing | null>(null);
    const [confirming, setConfirming] = useState<Confirming | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);

    // 自己建的：不是固定那张，也没有出处。
    const rows = useMemo(
        () => playlists.filter(playlist => !playlist.isFavorite && !playlist.origin),
        [playlists],
    );

    // 关掉时把没提交的改名与确认一起收掉：再打开是一张干净的列表。
    const close = () => {
        setEditing(null);
        setConfirming(null);
        onClose();
    };

    const commitRename = async () => {
        if (!editing) return;
        const name = editing.value.trim();
        const target = editing.id;
        if (!name) return;
        setBusyId(target);
        try {
            const renamed = await renameFoliaPlaylist(target, name);
            setStatusMessage({
                type: renamed ? 'success' : 'error',
                text: renamed ? t('foliaPlaylist.renamed', { name }) : t('status.playlistUpdateFailed'),
            });
        } catch (error) {
            console.warn('[FoliaPlaylist] Failed to rename a playlist', error);
            setStatusMessage({ type: 'error', text: t('status.playlistUpdateFailed') });
        } finally {
            setBusyId(null);
            setEditing(null);
        }
    };

    const commitDelete = async () => {
        if (!confirming) return;
        const target = confirming.id;
        const name = confirming.name;
        setBusyId(target);
        try {
            const removed = await deleteFoliaPlaylist(target);
            setStatusMessage({
                type: removed ? 'success' : 'error',
                text: removed ? t('foliaPlaylist.deleted', { name }) : t('status.playlistUpdateFailed'),
            });
        } catch (error) {
            console.warn('[FoliaPlaylist] Failed to delete a playlist', error);
            setStatusMessage({ type: 'error', text: t('status.playlistUpdateFailed') });
        } finally {
            setBusyId(null);
            setConfirming(null);
        }
    };

    return (
        <ThemedDialog
            isOpen={isOpen}
            onClose={close}
            isDaylight={isDaylight}
            title={t('home.foliaManageTitle')}
            description={t('home.foliaManageHint')}
            size="m"
            footer={<SheetButton onClick={close}>{t('localMusic.cancel')}</SheetButton>}
        >
            {rows.length === 0 ? (
                <p className="py-6 text-center text-xs leading-[19px] text-[color:var(--st-t3)]">
                    {t('home.foliaManageEmpty')}
                </p>
            ) : (
                <ul className="st-scroll -mx-1 flex max-h-[56vh] flex-col gap-1.5 overflow-y-auto px-1 pb-1">
                    {rows.map(playlist => {
                        const busy = busyId === playlist.id;
                        const isEditing = editing?.id === playlist.id;
                        const isConfirming = confirming?.id === playlist.id;
                        return (
                            <li
                                key={playlist.id}
                                data-folia-manage-row={playlist.id}
                                className="rounded-2xl bg-[var(--st-fill)] p-2.5"
                            >
                                {isEditing ? (
                                    <div className="flex items-center gap-2">
                                        <Cover playlist={playlist} />
                                        <input
                                            data-autofocus
                                            type="text"
                                            value={editing.value}
                                            onChange={event => setEditing({ id: playlist.id, value: event.target.value })}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Enter') void commitRename();
                                                if (event.key === 'Escape') setEditing(null);
                                            }}
                                            className="min-w-0 flex-1 rounded-full bg-[var(--st-fill2)] px-3 py-1.5 text-sm text-[color:var(--st-t1)] outline-none placeholder:text-[color:var(--st-t3)]"
                                            placeholder={t('localMusic.enterPlaylistName')}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => void commitRename()}
                                            disabled={busy || !editing.value.trim()}
                                            title={t('localMusic.save')}
                                            aria-label={t('localMusic.save')}
                                            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--st-fill2)] text-[color:var(--st-t1)] transition-colors disabled:opacity-35"
                                        >
                                            <Check size={14} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setEditing(null)}
                                            title={t('localMusic.cancel')}
                                            aria-label={t('localMusic.cancel')}
                                            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--st-fill2)] text-[color:var(--st-t2)] transition-colors"
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                ) : isConfirming ? (
                                    <div className="flex items-start gap-2.5">
                                        <Cover playlist={playlist} />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-medium text-[color:var(--st-t1)]">
                                                {t('home.foliaManageConfirmDelete', { name: confirming.name })}
                                            </p>
                                            <p className="mt-0.5 text-[11px] leading-[17px] text-[color:var(--st-t3)]">
                                                {t('localMusic.deletePlaylistMessage')}
                                            </p>
                                            <div className="mt-2 flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => void commitDelete()}
                                                    disabled={busy}
                                                    className="rounded-full bg-red-500 px-3 py-1.5 text-xs font-semibold text-white transition-opacity disabled:opacity-45"
                                                >
                                                    {t('home.foliaManageDeleteOne')}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirming(null)}
                                                    className="rounded-full bg-[var(--st-fill2)] px-3 py-1.5 text-xs text-[color:var(--st-t2)]"
                                                >
                                                    {t('localMusic.cancel')}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2.5">
                                        <Cover playlist={playlist} />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-medium text-[color:var(--st-t1)]">
                                                {playlist.name}
                                            </p>
                                            <p className="mt-0.5 text-[11px] leading-4 text-[color:var(--st-t3)]">
                                                {t('localPlaylistOrder.songCount', { count: playlist.entryCount })}
                                            </p>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setConfirming(null);
                                                    setEditing({ id: playlist.id, value: playlist.name });
                                                }}
                                                title={t('libraryTui.rename')}
                                                aria-label={`${t('libraryTui.rename')}：${playlist.name}`}
                                                className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--st-fill2)] px-2.5 text-xs text-[color:var(--st-t1)] transition-colors"
                                            >
                                                <Pencil size={12} />
                                                {t('libraryTui.rename')}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditing(null);
                                                    setConfirming({ id: playlist.id, name: playlist.name });
                                                }}
                                                title={t('home.foliaManageDeleteOne')}
                                                aria-label={`${t('home.foliaManageDeleteOne')}：${playlist.name}`}
                                                className="inline-flex h-8 items-center gap-1 rounded-full bg-red-500/12 px-2.5 text-xs text-red-500 transition-colors hover:bg-red-500/20"
                                            >
                                                <Trash2 size={12} />
                                                {t('home.foliaManageDeleteOne')}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </ThemedDialog>
    );
};

export default FoliaPlaylistManageDialog;