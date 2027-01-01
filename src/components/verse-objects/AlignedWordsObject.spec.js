import React from 'react';
import { act } from 'react-dom/test-utils';
import { mount } from 'enzyme';
import { AlignedWordsObject } from '.';

const word = (text, strong) => ({ text, strong, lemma: text, morph: 'Gr,N,,,,,NMS,', type: 'word', tag: 'w' });
const slave = word('δοῦλος', 'G14010');
const god = word('θεός', 'G23160');
const getLexiconData = (lexiconId, entryId) => ({ [lexiconId]: { [entryId]: { popup: { text: `entry ${entryId}` } } } });

const onOpenArticle = jest.fn();
const longComment = `${'word '.repeat(100)}end`;
const verseSense = { glosses: 'belt', topic: '', definition: '', comment: longComment, articles: ['articles/realia-6.6.md'] };
const getArticleData = (lexiconId, entryId) => ({ [lexiconId]: { [entryId]: { popup: { verseSense, onOpenArticle } } } });

const Verse = ({ words, getData = getLexiconData }) => (
  <div>
    {words.map((object, index) => (
      <AlignedWordsObject key={index} verseKey='1:1' originalWords={[object]} getLexiconData={getData}>
        {[object]}
      </AlignedWordsObject>
    ))}
  </div>
);

describe('AlignedWordsObject popup', () => {
  let verse;
  const popup = () => document.querySelector('[role="tooltip"]');
  const clickWord = (index) => {
    const element = verse.find('span[aria-haspopup="true"]').at(index).getDOMNode();
    act(() => {
      element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    act(() => { jest.runAllTimers(); });
    verse.update();
  };
  const send = (target, event) => {
    act(() => { target.dispatchEvent(event); });
    act(() => { jest.runAllTimers(); });
  };

  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '<div id="root"></div><div id="outside"></div>';
    document.createRange = () => ({ setStart() {}, setEnd() {}, commonAncestorContainer: document.body });
    verse = mount(<Verse words={[slave, god]} />, { attachTo: document.getElementById('root') });
  });

  afterEach(() => {
    verse.unmount();
    jest.useRealTimers();
  });

  it('is kept open by a click, and closed by another click on the word', () => {
    expect(popup()).toBeNull();
    clickWord(0);
    expect(popup().textContent).toContain('entry 1401');
    clickWord(0);
    expect(popup()).toBeNull();
  });

  it('is closed by its button, Escape and a click outside, but not by a click inside', () => {
    clickWord(0);
    send(popup(), new MouseEvent('mousedown', { bubbles: true }));
    expect(popup()).not.toBeNull();
    send(popup().querySelector('button[aria-label="Close"]'), new MouseEvent('click', { bubbles: true }));
    expect(popup()).toBeNull();

    clickWord(0);
    send(document.body, new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(popup()).toBeNull();

    clickWord(0);
    send(document.getElementById('outside'), new MouseEvent('mousedown', { bubbles: true }));
    expect(popup()).toBeNull();
  });

  it('is replaced by the popup of another word that is clicked', () => {
    clickWord(0);
    clickWord(1);
    expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1);
    expect(popup().textContent).toContain('entry 2316');
  });

  it('opens an article from a popup that is kept open, and closes the popup', () => {
    act(() => { verse.setProps({ getData: getArticleData }); });
    clickWord(0);
    const button = [...popup().querySelectorAll('button')].find(({ textContent }) => textContent === 'Background article');
    send(button, new MouseEvent('click', { bubbles: true }));
    expect(onOpenArticle).toHaveBeenCalledWith('articles/realia-6.6.md');
    expect(popup()).toBeNull();
  });

  describe('while hovering', () => {
    const isOpen = () => !!popup();
    const findButton = name => [...popup().querySelectorAll('button')].find(({ textContent }) => textContent === name);
    const click = target => send(target, new MouseEvent('click', { bubbles: true }));
    const leave = (target) => {
      send(target, new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
      act(() => { jest.runAllTimers(); }); // the first timers start the closing transition, and these finish it
    };
    const getWord = () => verse.find('span[aria-haspopup="true"]').at(0).getDOMNode();

    beforeEach(() => {
      onOpenArticle.mockClear();
      act(() => { verse.setProps({ getData: getArticleData }); });
      send(getWord(), new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body }));
      expect(isOpen()).toBe(true);
    });

    it('closes when the mouse leaves, unless the popup was clicked', () => {
      leave(getWord());
      expect(isOpen()).toBe(false);
      send(getWord(), new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body }));
      click(popup().querySelector('[data-test="lexicon-verse-sense"]'));
      leave(getWord());
      expect(isOpen()).toBe(true);
      expect(popup().querySelector('button[aria-label="Close"]')).not.toBeNull();
    });

    it('shows the whole comment and stays open with one click on Show more', () => {
      click(findButton('Show more'));
      leave(getWord());
      expect(popup().textContent).toContain(longComment);
    });

    it('opens an article with one click, and closes', () => {
      click(findButton('Background article'));
      expect(onOpenArticle).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(false);
    });
  });

  it('is closed when the word changes', () => {
    clickWord(0);
    act(() => { verse.setProps({ words: [god, slave] }); });
    act(() => { jest.runAllTimers(); });
    expect(popup()).toBeNull();
  });
});
