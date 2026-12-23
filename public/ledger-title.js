'use strict';

(function (root) {
  const CJK = /[\u4e00-\u9fff]/;
  const LATIN_LETTER = /\p{Script=Latin}/u;
  const QUANTITY_UNIT = '瓶個份杯罐包盒片條碗盤顆支袋串塊張本雙對組入';

  function latinAlnumCount(text) {
    return (String(text).match(/[\p{Script=Latin}0-9]/gu) || []).length;
  }

  function isQuantityToken(token) {
    const value = String(token ?? '');
    if (!value) return false;
    if (new RegExp(`^\\d+(?:[.,]\\d+)?(?:kg|g|ml|cl|l)?$`, 'i').test(value)) return true;
    if (new RegExp(`^[${QUANTITY_UNIT}]$`).test(value)) return true;
    return new RegExp(`^\\d+(?:[.,]\\d+)?[${QUANTITY_UNIT}]$`).test(value);
  }

  function splitDetailPrice(line) {
    const match = String(line).match(/^(.*\S)\s+(\d+(?:[.,]\d+)?)\s+([A-Za-z]{3})$/);
    return match ? { label: match[1], price: `${match[2]} ${match[3]}` } : null;
  }

  function splitStandardBilingual(tokens) {
    const cjkIndex = tokens.findIndex((token) => CJK.test(token));
    if (cjkIndex <= 0) return null;
    const original = tokens.slice(0, cjkIndex).join(' ');
    if (CJK.test(original) || latinAlnumCount(original) < 2) return null;
    return { primary: tokens.slice(cjkIndex).join(' '), original };
  }

  function splitReverseBilingual(tokens) {
    if (!tokens.length || !CJK.test(tokens[0])) return null;
    let chineseEnd = 0;
    while (chineseEnd < tokens.length && CJK.test(tokens[chineseEnd])) chineseEnd += 1;
    if (chineseEnd === 0 || chineseEnd >= tokens.length) return null;

    let foreignEnd = chineseEnd;
    while (
      foreignEnd < tokens.length
      && !CJK.test(tokens[foreignEnd])
      && LATIN_LETTER.test(tokens[foreignEnd])
    ) {
      foreignEnd += 1;
    }
    if (foreignEnd === chineseEnd) return null;

    const original = tokens.slice(chineseEnd, foreignEnd).join(' ');
    if (latinAlnumCount(original) < 2) return null;

    const quantityTokens = tokens.slice(foreignEnd);
    if (quantityTokens.some((token) => !isQuantityToken(token))) return null;

    const chinese = tokens.slice(0, chineseEnd).join(' ');
    const quantity = quantityTokens.join(' ');
    return { primary: quantity ? `${chinese} ${quantity}` : chinese, original };
  }

  function splitBilingualLabel(label) {
    const text = String(label ?? '').trim();
    if (!text) return { primary: '', original: '' };
    const tokens = text.split(/\s+/);
    const split = splitStandardBilingual(tokens) || splitReverseBilingual(tokens);
    return split ?? { primary: text, original: '' };
  }

  function parseDetailLine(line) {
    const text = String(line ?? '').trim();
    const priced = splitDetailPrice(text);
    const label = priced ? priced.label : text;
    const split = splitBilingualLabel(label);
    return {
      primary: split.primary,
      original: split.original,
      price: priced ? priced.price : '',
      label,
    };
  }

  const api = { splitDetailPrice, splitBilingualLabel, parseDetailLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof globalThis !== 'undefined' ? globalThis : this);
