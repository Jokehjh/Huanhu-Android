import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readReducedMotion } from '../../stores/useMotionSettingsStore';
import '../../styles/welcomeSplash.css';

// src/components/welcome/WelcomeSplash.tsx
// 第一次打开、以及每次版本号变了（覆盖安装）时出现的开屏：
// 背景是流动的湖水，十道半透明水流从四面八方聚到正中间，收成图标；
// 图标落定后名字、说明、按钮依次浮现。点「开始体验」才从中间生成水圈，
// 一圈水波向外扩散后进入应用——不点就停在这里，不会自己走。

const STORAGE_KEY = 'huanhu.welcome.version';
// 和 welcomeSplash.css 里的时长对齐：先让文字退场，190ms 后水面从中间荡开，
// 780ms 长到盖满整块屏幕（一镜到底），再多留 60ms 收尾。
const REVEAL_DELAY_MS = 190;
const REVEAL_MS = 900;
const TAIL_MS = 60;

type Phase = 'enter' | 'leaving' | 'fading' | 'gone';

/** 关键颜色直接写在元素上，避免被主题变量或系统强制配色冲淡。 */
const INK = '#eafcff';
const INK_SOFT = '#bad9e6';
const INK_FAINT = 'rgba(186, 217, 230, 0.66)';

/** 和 welcomeSplash.css 里的底色一致，写在这里是为了任何样式表都盖不掉。 */
const SHELL_BACKGROUND = [
    'radial-gradient(120% 78% at 50% 26%, rgba(33, 116, 148, 0.42) 0%, rgba(6, 32, 45, 0) 62%)',
    'radial-gradient(96% 60% at 14% 88%, rgba(38, 140, 118, 0.28) 0%, rgba(4, 18, 27, 0) 70%)',
    'radial-gradient(90% 56% at 88% 74%, rgba(28, 92, 140, 0.3) 0%, rgba(4, 18, 27, 0) 72%)',
    'linear-gradient(180deg, #06202d 0%, #04121b 56%, #030d14 100%)',
].join(', ');

export const WelcomeSplash: React.FC = () => {
    const { t } = useTranslation();
    const [phase, setPhase] = useState<Phase>(() => {
        // 版本没变过就当作已经看过：老用户升级前不该每次冷启动都停在这一页。
        try {
            return localStorage.getItem(STORAGE_KEY) === __APP_VERSION__ ? 'gone' : 'enter';
        } catch {
            return 'enter';
        }
    });
    // 会聚点要落在图标上，而不是屏幕正中：量一次图标中心相对屏幕中心的位移。
    const [focusY, setFocusY] = useState(0);
    const mark = useRef<HTMLDivElement | null>(null);
    // index.html 的冷启动遮罩已经演过「水汇成图标」；接着那一帧走，不重播。
    const [continuing] = useState(() => Boolean((window as unknown as { __hhColdSplash?: boolean }).__hhColdSplash));
    const reduced = useRef(false);
    const timers = useRef<number[]>([]);
    const cta = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
        const el = mark.current;
        if (el) {
            const rect = el.getBoundingClientRect();
            setFocusY(Math.round(rect.top + rect.height / 2 - window.innerHeight / 2));
        }
        reduced.current = readReducedMotion('uiMicroMotion');
        return () => {
            timers.current.forEach(id => window.clearTimeout(id));
            timers.current = [];
        };
    }, []);

    const finish = useCallback(() => {
        try {
            localStorage.setItem(STORAGE_KEY, __APP_VERSION__);
        } catch { /* 存不进去就下次再看一遍，不算错 */ }
        setPhase('gone');
    }, []);

    // 自己写一套「按下收、松手弹」：全局那套是按 0.938 缩一下，这里想要更明显的果冻感。
    const pressDown = useCallback(() => {
        const el = cta.current;
        if (!el) return;
        el.classList.remove('is-pop');
        el.classList.add('is-press');
    }, []);

    const pressUp = useCallback(() => {
        const el = cta.current;
        if (!el || !el.classList.contains('is-press')) return;
        el.classList.remove('is-press');
        el.classList.add('is-pop');
    }, []);

    const start = useCallback(() => {
        // 先记下这一版已经看过：动画途中被系统杀掉也不会再弹一遍。
        try {
            localStorage.setItem(STORAGE_KEY, __APP_VERSION__);
        } catch { /* 存不进去就下次再看一遍，不算错 */ }
        // 收尾交给 leaving 那套过渡，别让回弹动画和它抢 transform。
        cta.current?.classList.remove('is-press', 'is-pop');
        if (reduced.current) {
            // 不要动效的人：直接换页，不留空档。
            setPhase('fading');
            timers.current.push(window.setTimeout(finish, 160));
            return;
        }
        setPhase('leaving');
        timers.current.push(window.setTimeout(finish, REVEAL_DELAY_MS + REVEAL_MS + TAIL_MS));
    }, [finish]);

    if (phase === 'gone') return null;

    return (
        <div
            className={`jk-welcome${phase === 'leaving' ? ' is-leaving is-revealing' : ''}${phase === 'fading' ? ' is-fading' : ''}${reduced.current ? ' is-quiet' : ''}${continuing ? ' is-continuing' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-label={t('welcome.title')}
            style={{
                backgroundColor: '#04121b',
                backgroundImage: SHELL_BACKGROUND,
                color: INK,
                ['--hh-focus-y' as string]: `${focusY}px`,
            }}
        >
            {/* 背景：流动的湖水，几道很宽的水带缓慢横移 + 一层极淡水纹 */}
            <div className="jk-welcome-bg" aria-hidden>
                <span className="hh-flow is-a" />
                <span className="hh-flow is-b" />
                <span className="hh-flow is-c" />
                <span className="hh-flow is-d" />
            </div>

            {/* 汇聚：三整块锥形水光从四周收向中心，中心一团亮水，外加两圈收缩的水涡 */}
            <div className="hh-converge" aria-hidden>
                <span className="hh-inflow" />
                <span className="hh-inflow is-mint" />
                <span className="hh-inflow is-sheet" />
                <span className="hh-core" />
            </div>

            <div className="jk-welcome-body">
                <div className="jk-welcome-icon" ref={mark}>
                    <span className="jk-welcome-halo" aria-hidden />
                    <img src="/huanhu-icon.png" alt="" draggable={false} />
                </div>
                <h1 className="jk-welcome-title" style={{ color: INK }}>幻湖</h1>
                <p className="jk-welcome-tagline" style={{ color: INK_SOFT }}>{t('welcome.tagline')}</p>
            </div>

            <div className="jk-welcome-foot">
                <button
                    ref={cta}
                    type="button"
                    className="jk-welcome-cta"
                    data-jk-press="none"
                    style={{ color: INK }}
                    onPointerDown={pressDown}
                    onPointerUp={pressUp}
                    onPointerCancel={pressUp}
                    onPointerLeave={pressUp}
                    onAnimationEnd={(event) => {
                        if (event.animationName === 'hh-welcome-cta-pop') cta.current?.classList.remove('is-pop');
                    }}
                    onClick={start}
                >
                    <span className="jk-welcome-cta-label">{t('welcome.start')}</span>
                </button>
                <p className="jk-welcome-version" style={{ color: INK_FAINT }}>v{__APP_VERSION__}</p>
            </div>

            {/* 点下去才生成水圈：两圈透明水波从中间荡开，吃掉整页后进软件 */}
            {phase !== 'enter' && !reduced.current ? (
                <div className="hh-burst" aria-hidden>
                    <span className="hh-ring is-one" />
                    <span className="hh-ring is-two" />
                    <span className="hh-fill" />
                </div>
            ) : null}
        </div>
    );
};