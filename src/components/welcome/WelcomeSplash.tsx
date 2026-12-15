import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readReducedMotion } from '../../stores/useMotionSettingsStore';
import '../../styles/welcomeSplash.css';

// src/components/welcome/WelcomeSplash.tsx
// 第一次打开、以及每次版本号变了（覆盖安装）时出现的开屏（v5「荡入」）。
//
// 节奏参考屿灵那套开屏：
//   图标从屏幕左侧荡进来，冲过中心再荡回来几次，落定时压一下（果冻）；
//   微光先亮；「幻」「湖」先上浮，说明跟上，两条卖点一条一条展开，最后是按钮。
//   点「开始体验」：按钮先退 → 三道带碎粒的水环从中间推开 → 整层化掉，露出软件本体。
//
// 全过程的动画只有 transform / opacity，合成层直接跑；没有 mask、没有逐帧整屏重绘。

const STORAGE_KEY = 'huanhu.welcome.version';
// 和 welcomeSplash.css 对齐：340ms 让内容退场，300ms 起整层化掉走 760ms，再多留 60ms 收尾。
const REVEAL_DELAY_MS = 300;
const REVEAL_MS = 760;
const TAIL_MS = 60;

type Phase = 'enter' | 'leaving' | 'fading' | 'gone';

/** 关键颜色直接写在元素上，避免被主题变量或系统强制配色冲淡。 */
const INK = '#ffffff';
const INK_SOFT = '#bcddec';

/** 和 welcomeSplash.css 里的底色一致，写在这里是为了任何样式表都盖不掉。 */
const SHELL_BACKGROUND = 'linear-gradient(180deg, #08202b 0%, #04121b 52%, #020a0f 100%)';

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
    const reduced = useRef(false);
    const timers = useRef<number[]>([]);
    const cta = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
        reduced.current = readReducedMotion('uiMicroMotion');
        // 开屏这层是满屏深色，但页面/窗口如果还是浅色，屏幕四边会透出细细一圈白边。
        // 挂载期间给 <html> 打个标记，把底一起压深，退场时再摘掉。
        document.documentElement.classList.add('wl-splash-active');
        return () => {
            document.documentElement.classList.remove('wl-splash-active');
            timers.current.forEach(id => window.clearTimeout(id));
            timers.current = [];
        };
    }, []);

    const finish = useCallback(() => {
        // 存储已经在 start 里写过了：这里再写一次会在转场最卡的那一帧同步落盘。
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
            timers.current.push(window.setTimeout(finish, 200));
            return;
        }
        setPhase('leaving');
        timers.current.push(window.setTimeout(finish, REVEAL_DELAY_MS + REVEAL_MS + TAIL_MS));
    }, [finish]);

    if (phase === 'gone') return null;

    const leaving = phase === 'leaving';

    return (
        <div
            className={`wl-launch${leaving ? ' is-leaving' : ''}${phase === 'fading' ? ' is-fading' : ''}${reduced.current ? ' is-quiet' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-label={t('welcome.title')}
            style={{
                backgroundColor: '#04121b',
                backgroundImage: SHELL_BACKGROUND,
                color: INK,
            }}
        >
            {/* 底：深湖渐变 + 中心一团微光 */}
            <div className="wl-veil" aria-hidden />
            <div className="wl-glow" aria-hidden />

            <div className="wl-body">
                <div className="wl-mark">
                    <div className="wl-mark-scale">
                        <img className="wl-icon" src="/huanhu-icon.png" alt="" draggable={false} />
                    </div>
                </div>
                <h1 className="wl-title" style={{ color: INK }}>
                    <span>幻</span>
                    <span>湖</span>
                </h1>
                <p className="wl-tagline" style={{ color: INK_SOFT }}>{t('welcome.tagline')}</p>
                <ul className="wl-points">
                    <li>{t('welcome.pitch1')}</li>
                    <li>{t('welcome.pitch2')}</li>
                </ul>
            </div>

            <div className="wl-foot">
                <button
                    ref={cta}
                    type="button"
                    className="wl-cta"
                    data-jk-press="none"
                    style={{ color: '#04121b' }}
                    onPointerDown={pressDown}
                    onPointerUp={pressUp}
                    onPointerCancel={pressUp}
                    onPointerLeave={pressUp}
                    onAnimationEnd={(event) => {
                        if (event.animationName === 'wl-cta-pop') cta.current?.classList.remove('is-pop');
                    }}
                    onClick={start}
                >
                    <span className="wl-cta-label">{t('welcome.start')}</span>
                </button>
            </div>

            {/* 点下去才生成水环：三道薄环 + 两层碎粒，从图标位置推开到四角 */}
            {leaving && !reduced.current ? (
                <div className="wl-wipe" aria-hidden>
                    <div className="wl-ring" />
                    <div className="wl-ring" />
                    <div className="wl-ring" />
                    <div className="wl-grain" />
                    <div className="wl-grain" />
                </div>
            ) : null}
        </div>
    );
};