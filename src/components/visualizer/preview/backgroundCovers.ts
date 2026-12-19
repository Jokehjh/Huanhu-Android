import type { VisualizerBackgroundMode } from '../../../types';

// src/components/visualizer/preview/backgroundCovers.ts
// Static cover art for the background picker grid: one still image per built-in background,
// chosen to match how that background actually looks. The picker shows these images directly
// instead of running each background renderer on a sample song to grab a frame.

import coverCommon from '../../../../assets/visualizer-covers/cover-common.jpg';
import coverMonet from '../../../../assets/visualizer-covers/cover-monet.jpg';
import coverNomand from '../../../../assets/visualizer-covers/cover-nomand.jpg';
import coverLatent from '../../../../assets/visualizer-covers/cover-latent.jpg';
import coverUrl from '../../../../assets/visualizer-covers/cover-url.jpg';
import coverSora from '../../../../assets/visualizer-covers/cover-sora.jpg';

/** Built-in background -> static cover image URL. */
const BACKGROUND_COVERS: Readonly<Record<string, string>> = {
    common: coverCommon,
    monet: coverMonet,
    nomand: coverNomand,
    latent: coverLatent,
    url: coverUrl,
    sora: coverSora,
};

/** Fallback for any background this map has no art for (e.g. a mod-added one). */
export const getBackgroundCover = (mode: VisualizerBackgroundMode): string | undefined => BACKGROUND_COVERS[mode];
