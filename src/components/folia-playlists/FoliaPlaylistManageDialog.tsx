import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import ThemedDialog from '../shared/ThemedDialog';
import { SheetButton } from '../shared/Sheet';
import { deleteFoliaPlaylist, renameFoliaPlaylist } from '../../services/foliaPlaylist/foliaPlaylistService';
import { setStatusMessage } from '../../stores/useStatusMessageStore';
import type { FoliaPlaylistSummary } from '../../types/foliaPlaylist';

// src/components/folia-playlists/FoliaPlaylistManageDialog.tsx
// Folia 页右上角「管理歌单」画的东西：自己建的歌单，一行一张，改名或删掉。
//
// 以前改名与删除只在歌单自己的集合页里；主人希望这一步在首页就能做完，于是把原来「导入歌单」
// 那一格换成了这个入口。只列自己建的（转存来的有出处，删掉会把出处一起丢掉，留在它的集合页里处理）；
// 「我喜欢的音乐」是固定的那张，不列。一次只有一行在改名或等确认，不会同时铺开。

type Props = {
    isOpen: boolean;
    playlists: readonly FoliaPlaylistSummary[];
    isDaylight?: boolean;
    onClose: () => void;
};

type Editing = { id: string; value: string };
type Confirming = { id: string; name: string };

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
                <ul className="flex flex-col gap-1.5">
                    {rows.map(playlist => {
                        const busy = busyId === playlist.id;
                        const isEditing = editing?.id === playlist.id;
                        const isConfirming = confirming?.id === playlist.id;
                        return (
                            <li
                                key={playlist.id}
                                data-folia-manage-row={playlist.id}
                                className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2"
                            >
                                {isEditing ? (
                                    <div className="flex items-center gap-1.5">
                                        <input
                                            data-autofocus
                                            type="text"
                                            value={editing.value}
                                            onChange={event => setEditing({ id: playlist.id, value: event.target.value })}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Enter') void commitRename();
                                                if (event.key === 'Escape') setEditing(null);
                                            }}
                                            className="min-w-0 flex-1 rounded-full bg-white/10 px-3 py-1.5 text-sm text-white outline-none placeholder:text-white/35"
                                            placeholder={t('localMusic.enterPlaylistName')}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => void commitRename()}
                                            disabled={busy || !editing.value.trim()}
                                            title={t('localMusic.save')}
                                            aria-label={t('localMusic.save')}
                                            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/12 text-white/85 transition-colors hover:bg-white/20 disabled:opacity-35"
                                        >
                                            <Check size={14} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setEditing(null)}
                                            title={t('localMusic.cancel')}
                                            aria-label={t('localMusic.cancel')}
                                            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/8 text-white/60 transition-colors hover:bg-white/16"
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                ) : isConfirming ? (
                                    <div className="flex items-center gap-1.5">
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm text-white/90">{confirming.name}</p>
                                            <p className="mt-0.5 text-[11px] leading-4 text-white/45">
                                                {t('localMusic.deletePlaylistMessage')}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => void commitDelete()}
                                            disabled={busy}
                                            className="shrink-0 rounded-full bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-400 transition-colors hover:bg-red-500/25 disabled:opacity-40"
                                        >
                                            {t('localMusic.deletePlaylist')}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setConfirming(null)}
                                            className="shrink-0 rounded-full bg-white/8 px-3 py-1.5 text-xs text-white/60 transition-colors hover:bg-white/16"
                                        >
                                            {t('localMusic.cancel')}
                                        </button>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2">
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm text-white/90">{playlist.name}</p>
                                            <p className="mt-0.5 text-[11px] leading-4 text-white/40">
                                                {t('localPlaylistOrder.songCount', { count: playlist.entryCount })}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setConfirming(null);
                                                setEditing({ id: playlist.id, value: playlist.name });
                                            }}
                                            title={t('libraryTui.rename')}
                                            aria-label={t('libraryTui.rename')}
                                            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/8 text-white/70 transition-colors hover:bg-white/16"
                                        >
                                            <Pencil size={13} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setEditing(null);
                                                setConfirming({ id: playlist.id, name: playlist.name });
                                            }}
                                            title={t('localMusic.deletePlaylist')}
                                            aria-label={t('localMusic.deletePlaylist')}
                                            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-red-500/12 text-red-400 transition-colors hover:bg-red-500/22"
                                        >
                                            <Trash2 size={13} />
                                        </button>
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