import React from 'react';
import { mount } from 'enzyme';
import LexiconPopupContent, { getCommentStart, hasLexiconPopupData } from './LexiconPopupContent';

const popup = {
  lemma: 'בָּרָא',
  partOfSpeech: 'verb',
  brief: 'to create',
  text: '',
  verseSense: { glosses: 'to create', topic: 'Create', definition: 'to bring into existence' },
  otherSenses: [{ glosses: 'to clear', topic: 'Cut', lemma: '' }, { glosses: 'to be fat', topic: '', lemma: 'בָּרִיא' }],
  hiddenSensesCount: 2,
  source: 'UBS Dictionary of Biblical Hebrew',
};
const brief = 'to create, to clear';
popup.brief = brief;
const verb = { text: 'בָּרָ֣א', lemma: 'בָּרָא', morph: 'He,Vqp3ms', strong: 'H1254a' };

const show = (wordObject, lexiconData, translate) => mount(
  <div><LexiconPopupContent wordObject={wordObject} lexiconData={lexiconData} translate={translate} /></div>
);

describe('LexiconPopupContent', () => {
  it('shows the word, the sense for the verse, the other senses and the source', () => {
    const popupContent = show(verb, { uhl: { 1254: { popup } } });
    const text = popupContent.text();
    expect(text).toContain('Lemma: בָּרָא');
    expect(text.startsWith(`${verb.text}${brief} · verbLemma:`)).toBe(true);
    expect(text).toContain('Strongs: H1254a');
    expect(popupContent.find('[data-test="lexicon-verse-sense"]').text())
      .toEqual('Listed for this verseto create · Createto bring into existence');
    expect(popupContent.find('li').map(sense => sense.text())).toEqual(['to clear · Cut', 'בָּרִיא to be fat']);
    expect(text).toContain('Other senses');
    expect(text).toContain('and 2 more');
    expect(text).toContain('UBS Dictionary of Biblical Hebrew');
  });

  it('leaves out the short gloss when it is the same as a sense', () => {
    const text = show(verb, { uhl: { 1254: { popup: { ...popup, brief: 'to clear' } } } }).text();
    expect(text.split('to clear')).toHaveLength(2);
  });

  it('shows the short gloss of a basic entry next to the word', () => {
    const basic = { ...popup, partOfSpeech: '', verseSense: null, otherSenses: [], hiddenSensesCount: 0, text: 'long text' };
    const text = show(verb, { uhl: { 1254: { popup: basic } } }).text();
    expect(text.startsWith(`${verb.text}${brief}Lemma:`)).toBe(true);
    expect(text.split(brief)).toHaveLength(2);
    expect(text).toContain('long text');
  });

  it('highlights nothing when no sense is listed for the verse', () => {
    const popupContent = show(verb, { uhl: { 1254: { popup: { ...popup, verseSense: null } } } });
    expect(popupContent.find('[data-test="lexicon-verse-sense"]')).toHaveLength(0);
    expect(popupContent.text()).not.toContain('Other senses');
    expect(popupContent.text()).toContain('Senses');
  });

  it('shows the main part of a Hebrew word before its prefix', () => {
    const word = { ...verb, text: 'וַ\u2060יִּבְרָ֨א', morph: 'He,C:Vqw3ms', strong: 'c:H1254a' };
    const parts = show(word, { uhl: { 1254: { popup } } }).find('bdi').map(part => part.text());
    expect(parts[0]).toEqual('יִּבְרָ֨א');
    expect(parts[parts.length - 1]).toEqual('וַ');
  });

  it('uses the translations of the app, and shows text as text', () => {
    const translate = (key, params) => (key === 'lexicon_popup.more_senses' ? `y ${params.count} más` : key);
    const basic = { ...popup, text: 'a <b>place</b>' };
    const text = show(verb, { uhl: { 1254: { popup: basic } } }, translate).text();
    expect(text).toContain('y 2 más');
    expect(text).toContain('Listed for this verse');
    expect(text).toContain('a <b>place</b>');
  });
});

describe('comment and articles of the sense for the verse', () => {
  const longComment = `${'word '.repeat(100)}end`;
  const showDetails = (details, props, onOpenArticle = jest.fn()) => mount(
    <div>
      <LexiconPopupContent
        wordObject={verb}
        lexiconData={{ uhl: { 1254: { popup: { ...popup, verseSense: { ...popup.verseSense, ...details }, onOpenArticle } } } }}
        {...props}
      />
    </div>
  );
  const hint = 'Click the word to keep this open and read more';

  it('shows a short comment in full, without a button', () => {
    const content = showDetails({ comment: 'Short advice.', articles: [] }, { isPinned: false });
    expect(content.find('[data-test="lexicon-comment"]').text()).toEqual('UBS commentShort advice.');
    expect(content.find('button')).toHaveLength(0);
    expect(content.text()).not.toContain(hint);
  });

  it('opens and closes the rest of a long comment while the popup is kept open', () => {
    const content = showDetails({ comment: longComment }, { isPinned: true });
    expect(content.text()).not.toContain('end');
    content.find('button').simulate('click');
    expect(content.text()).toContain(longComment);
    expect(content.find('button').text()).toEqual('Show less');
    content.find('button').simulate('click');
    expect(content.text()).not.toContain('end');
  });

  it('says how to read more while hovering', () => {
    const content = showDetails({ comment: longComment, articles: ['articles/a.md'] }, { isPinned: false });
    expect(content.find('button')).toHaveLength(0);
    expect(content.find('[data-test="lexicon-articles"]').text()).toEqual('Background article');
    expect(content.text()).toContain(hint);
  });

  it('opens an article and then closes the popup', () => {
    const onOpenArticle = jest.fn();
    const onClose = jest.fn();
    const content = showDetails({ articles: ['articles/a.md', 'articles/b.md'] }, { isPinned: true, onClose }, onOpenArticle);
    expect(content.find('button').map(button => button.text())).toEqual(['Background article 1', 'Background article 2']);
    content.find('button').at(1).simulate('click');
    expect(onOpenArticle).toHaveBeenCalledWith('articles/b.md');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows only the start of the comment in a popup that cannot be kept open', () => {
    const content = showDetails({ comment: longComment, articles: ['articles/a.md'] });
    expect(content.text()).toContain('…');
    expect(content.find('button')).toHaveLength(0);
    expect(content.find('[data-test="lexicon-articles"]')).toHaveLength(0);
    expect(content.text()).not.toContain(hint);
  });

  it('shows no articles if the app cannot open them', () => {
    const content = showDetails({ articles: ['articles/a.md'] }, { isPinned: true }, null);
    expect(content.find('[data-test="lexicon-articles"]')).toHaveLength(0);
  });
});

describe('getCommentStart', () => {
  it('ends at a word, and is not used to hide only a few characters', () => {
    expect(getCommentStart('a'.repeat(350))).toEqual('a'.repeat(350));
    expect(getCommentStart(`${'a'.repeat(298)} ${'b'.repeat(100)}`)).toEqual(`${'a'.repeat(298)}…`);
    expect(getCommentStart('a'.repeat(400))).toEqual(`${'a'.repeat(300)}…`);
  });
});

describe('hasLexiconPopupData', () => {
  it('is true only when a gloss has popup data', () => {
    expect(hasLexiconPopupData({ uhl: { 1254: { long: 'x', popup } } })).toBe(true);
    expect(hasLexiconPopupData({ uhl: { 1254: { long: 'Not ready' } } })).toBe(false);
    expect(hasLexiconPopupData({ uhl: { 1254: null } })).toBe(false);
    expect(hasLexiconPopupData(null)).toBe(false);
  });
});
