// Site-wide scale: makes the UI at 100% browser zoom look like it did at 90%.
// Every CSS px length is turned into rem at build time (16px = 1rem); src/styles.css then sets the
// root size: 90% on desktop-sized screens, 100% on phones. 1px hairlines stay in px. Media queries
// stay in px, so layouts switch at the same window widths as before.
import pxtorem from 'postcss-pxtorem';

// Keep px inside sin()/cos()/tan() maths (open-glass-ui light offsets): as rem, Vite's minifier turns
// "x * 0.625rem" into "x / 1.6rem", which is invalid CSS and drops the whole declaration.
// Upper-case PX is valid CSS and is skipped by postcss-pxtorem.
const keepTrigPx = () => ({
  postcssPlugin: 'keep-trig-px',
  Declaration(decl) {
    if (/\b(?:sin|cos|tan)\(/i.test(decl.value)) decl.value = decl.value.replace(/(\d)px\b/g, '$1PX');
  },
});
keepTrigPx.postcss = true;

export default {
  plugins: [keepTrigPx(), pxtorem({ rootValue: 16, propList: ['*'], minPixelValue: 2, mediaQuery: false })],
};
