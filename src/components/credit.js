/*
  "Made by Cidra", linking to the maker's LinkedIn. Shown at the bottom of
  the sign-in screen and the account menu, next to the Privacy link.

  target="_blank" opens LinkedIn in a new tab, so the app stays open.
  rel="noopener" stops the new tab from being able to control this one.
*/
import { t } from '../lib/i18n.js';

const LINKEDIN = 'https://www.linkedin.com/in/cidrahamidaddin/';

export const credit = () => `
  <p class="credit">${t('madeBy')}
    <a href="${LINKEDIN}" target="_blank" rel="noopener">${t('makerName')}</a>
    <span aria-hidden="true">·</span>
    <a href="#/privacy">${t('privacyTitle')}</a></p>`;
