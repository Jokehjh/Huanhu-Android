import type { VisualizerMode } from '../../../types';

// src/components/visualizer/preview/lyricStyleCovers.ts
// Static cover art for the lyric-style picker grid: one still image per built-in style, chosen to
// match the style's name. The picker shows these images directly instead of running each renderer
// on a sample song to grab a frame.

import coverCadenza from '../../../../assets/visualizer-covers/cover-cadenza.jpg';
import coverCappella from '../../../../assets/visualizer-covers/cover-cappella.jpg';
import coverCladdagh from '../../../../assets/visualizer-covers/cover-claddagh.jpg';
import coverClassic from '../../../../assets/visualizer-covers/cover-classic.jpg';
import coverDiorama from '../../../../assets/visualizer-covers/cover-diorama.jpg';
import coverNebbia from '../../../../assets/visualizer-covers/cover-nebbia.jpg';
import coverFume from '../../../../assets/visualizer-covers/cover-fume.jpg';
import coverHanabi from '../../../../assets/visualizer-covers/cover-hanabi.jpg';
import coverLumiere from '../../../../assets/visualizer-covers/cover-lumiere.jpg';
import coverMachi from '../../../../assets/visualizer-covers/cover-machi.jpg';
import coverMetaphor from '../../../../assets/visualizer-covers/cover-metaphor.jpg';
import coverMonet from '../../../../assets/visualizer-covers/cover-monet.jpg';
import coverPartita from '../../../../assets/visualizer-covers/cover-partita.jpg';
import coverPendolo from '../../../../assets/visualizer-covers/cover-pendolo.jpg';
import coverSonnet from '../../../../assets/visualizer-covers/cover-sonnet.jpg';
import coverStill from '../../../../assets/visualizer-covers/cover-still.jpg';
import coverTempera from '../../../../assets/visualizer-covers/cover-tempera.jpg';
import coverTilt from '../../../../assets/visualizer-covers/cover-tilt.jpg';

/** Built-in style -> static cover image URL. */
export const LYRIC_STYLE_COVERS: Readonly<Record<string, string>> = {
    cadenza: coverCadenza,
    cappella: coverCappella,
    claddagh: coverCladdagh,
    classic: coverClassic,
    diorama: coverDiorama,
    nebbia: coverNebbia,
    fume: coverFume,
    hanabi: coverHanabi,
    lumiere: coverLumiere,
    machi: coverMachi,
    metaphor: coverMetaphor,
    monet: coverMonet,
    partita: coverPartita,
    pendolo: coverPendolo,
    sonnet: coverSonnet,
    still: coverStill,
    tempera: coverTempera,
    tilt: coverTilt,
};

/** Fallback for any mode this map has no art for (e.g. a mod-added style). */
export const getLyricStyleCover = (mode: VisualizerMode): string | undefined => LYRIC_STYLE_COVERS[mode];
