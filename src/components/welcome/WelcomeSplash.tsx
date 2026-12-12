import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readReducedMotion } from '../../stores/useMotionSettingsStore';
import '../../styles/welcomeSplash.css';

// src/components/welcome/WelcomeSplash.tsx
// 第一次打开、以及每次版本号变了（覆盖安装）时出现的开屏（v4「光环」）：
// 深湖底亮起一团中心微光 → 一圈细光环顺时针画满 → 环里落出图标 →
// 「幻」「湖」两个字上浮 → 说明、按钮、版本号。
// 点「开始体验」中间开出一个洞，洞沿着一圈水波涨到四角，露出下面的软件本体。

const STORAGE_KEY = 'huanhu.welcome.version';
// 和 welcomeSplash.css 里的时长对齐：先让文字退场，120ms 后水面从中间荡开，
// 820ms 长到盖满整块屏幕（一镜到底），再多留 60ms 收尾。
const REVEAL_DELAY_MS = 120;
const REVEAL_MS = 820;
const TAIL_MS = 60;

type Phase = 'enter' | 'leaving' | 'fading' | 'gone';

/** 关键颜色直接写在元素上，避免被主题变量或系统强制配色冲淡。 */
const INK = '#ffffff';
const INK_SOFT = '#dceffa';

/** 和 welcomeSplash.css 里的底色一致，写在这里是为了任何样式表都盖不掉。 */
const SHELL_BACKGROUND = 'linear-gradient(180deg, #071b24 0%, #04121b 52%, #020a0f 100%)';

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
        document.documentElement.classList.add('hl-splash-active');
        return () => {
            document.documentElement.classList.remove('hl-splash-active');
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
            className={`hl-launch${phase === 'leaving' ? ' is-opening' : ''}${phase === 'fading' ? ' is-fading' : ''}${reduced.current ? ' is-quiet' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-label={t('welcome.title')}
            style={{
                backgroundColor: '#04121b',
                backgroundImage: SHELL_BACKGROUND,
                color: INK,
            }}
        >
            {/* 底：单独一层不透明深湖渐变，主题改不动它 */}
            <div className="hl-veil" aria-hidden />

            {/* 中心一团微光：先亮起来，之后一直淡淡地待着 */}
            <div className="hl-glow" aria-hidden />

            <div className="hl-stage">
                <div className="hl-mark">
                    {/* 细光环：靠 dashoffset 从 12 点方向画满一圈 */}
                    <svg className="hl-ring" viewBox="0 0 240 240" aria-hidden focusable="false">
                        <circle cx="120" cy="120" r="112" />
                    </svg>
                    <img className="hl-icon" src="/huanhu-icon.png" alt="" draggable={false} />
                </div>
                <h1 className="hl-title" style={{ color: INK }}>
                    <span>幻</span>
                    <span>湖</span>
                </h1>
                <div className="hl-pitch">
                    <p className="hl-tagline" style={{ color: INK_SOFT }}>{t('welcome.tagline')}</p>
                    <p className="hl-tagline is-second" style={{ color: INK_SOFT }}>{t('welcome.pitch1')}</p>
                    <p className="hl-tagline is-third" style={{ color: INK_SOFT }}>{t('welcome.pitch2')}</p>
                </div>
            </div>

            <div className="hl-foot">
                <button
                    ref={cta}
                    type="button"
                    className="hl-cta"
                    data-jk-press="none"
                    style={{ color: INK }}
                    onPointerDown={pressDown}
                    onPointerUp={pressUp}
                    onPointerCancel={pressUp}
                    onPointerLeave={pressUp}
                    onAnimationEnd={(event) => {
                        if (event.animationName === 'hl-cta-pop') cta.current?.classList.remove('is-pop');
                    }}
                    onClick={start}
                >
                    <span className="hl-cta-label">{t('welcome.start')}</span>
                </button>
            </div>

            {/* 点下去才生成水波：两道薄环从图标大小推出去，跟洞一起长到四角 */}
            {phase !== 'enter' && !reduced.current ? (
                <div className="hl-wave" aria-hidden>
                    <span />
                    <span />
                </div>
            ) : null}
        </div>
    );
};