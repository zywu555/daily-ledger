'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { parseDetailLine, splitDetailPrice, splitBilingualLabel } = require('../public/ledger-title.js');

describe('splitDetailPrice', () => {
  it('keeps trailing CZK and EUR prices', () => {
    assert.deepEqual(splitDetailPrice('熱蜂蜜酒 1 100 CZK'), { label: '熱蜂蜜酒 1', price: '100 CZK' });
    assert.deepEqual(splitDetailPrice('BI Knoblauch Salz 90g 大蒜鹽90g 1 2.90 EUR'), {
      label: 'BI Knoblauch Salz 90g 大蒜鹽90g 1',
      price: '2.90 EUR',
    });
    assert.deepEqual(splitDetailPrice('糖果 0.154kg 137.06 CZK'), {
      label: '糖果 0.154kg',
      price: '137.06 CZK',
    });
  });

  it('returns null when a line has no trailing price', () => {
    assert.equal(splitDetailPrice('紀念品'), null);
    assert.equal(splitDetailPrice('SOUVENIR 紀念品 1'), null);
  });
});

describe('parseDetailLine bilingual items', () => {
  const cases = [
    {
      line: 'Sp. s krevetami a mušlemi 鮮蝦淡菜麵 1 108 CZK',
      primary: '鮮蝦淡菜麵 1',
      original: 'Sp. s krevetami a mušlemi',
      price: '108 CZK',
    },
    {
      line: 'BI Knoblauch Salz 90g 大蒜鹽90g 1 2.90 EUR',
      primary: '大蒜鹽90g 1',
      original: 'BI Knoblauch Salz 90g',
      price: '2.90 EUR',
    },
    {
      line: 'Peroni 0,33l Peroni啤酒 1 89 CZK',
      primary: 'Peroni啤酒 1',
      original: 'Peroni 0,33l',
      price: '89 CZK',
    },
    {
      line: 'Šampon PIVO original 啤酒洗髮精 2 瓶 8.50 EUR',
      primary: '啤酒洗髮精 2 瓶',
      original: 'Šampon PIVO original',
      price: '8.50 EUR',
    },
    {
      line: 'KOFOLA 0,5L Kofola捷克可樂 1 55 CZK',
      primary: 'Kofola捷克可樂 1',
      original: 'KOFOLA 0,5L',
      price: '55 CZK',
    },
    {
      line: 'Service Charge 服務費 1 30 CZK',
      primary: '服務費 1',
      original: 'Service Charge',
      price: '30 CZK',
    },
    {
      line: 'SOUVENIR 紀念品 1 4.90 EUR',
      primary: '紀念品 1',
      original: 'SOUVENIR',
      price: '4.90 EUR',
    },
    {
      line: '罌粟酥皮捲 Makový Štrúdl 1 95 CZK',
      primary: '罌粟酥皮捲 1',
      original: 'Makový Štrúdl',
      price: '95 CZK',
    },
  ];

  for (const example of cases) {
    it(`splits ${example.line}`, () => {
      assert.deepEqual(parseDetailLine(example.line), {
        primary: example.primary,
        original: example.original,
        price: example.price,
        label: example.line.replace(/\s+\d+(?:[.,]\d+)?\s+[A-Za-z]{3}$/, ''),
      });
    });
  }

  it('splits a bilingual line that has no trailing price', () => {
    assert.deepEqual(parseDetailLine('SOUVENIR 紀念品 1'), {
      primary: '紀念品 1',
      original: 'SOUVENIR',
      price: '',
      label: 'SOUVENIR 紀念品 1',
    });
  });
});

describe('parseDetailLine single-language items', () => {
  it('keeps pure Chinese items on one line', () => {
    assert.deepEqual(parseDetailLine('熱蜂蜜酒 1 100 CZK'), {
      primary: '熱蜂蜜酒 1',
      original: '',
      price: '100 CZK',
      label: '熱蜂蜜酒 1',
    });
    assert.deepEqual(parseDetailLine('水 2 瓶 36 CZK'), {
      primary: '水 2 瓶',
      original: '',
      price: '36 CZK',
      label: '水 2 瓶',
    });
    assert.deepEqual(parseDetailLine('紀念品'), {
      primary: '紀念品',
      original: '',
      price: '',
      label: '紀念品',
    });
  });

  it('does not split a brand-attached Chinese token without a separate original name', () => {
    assert.deepEqual(splitBilingualLabel('Peroni啤酒 1'), { primary: 'Peroni啤酒 1', original: '' });
  });

  it('does not split a foreign-only item', () => {
    assert.deepEqual(parseDetailLine('KOFOLA 0,5L 1 55 CZK'), {
      primary: 'KOFOLA 0,5L 1',
      original: '',
      price: '55 CZK',
      label: 'KOFOLA 0,5L 1',
    });
  });
});
