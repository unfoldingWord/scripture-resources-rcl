import React, { useState } from 'react';
import PropTypes from 'prop-types';
import { makeStyles } from '@material-ui/core/styles';

// TRICKY - importing from direct path gets around exported css styles which crashes nextjs
import {
  getMorphKeys,
  getStrongsParts,
  getWordParts,
  lexiconEntryIdFromStrongs,
  lexiconIdFromStrongs,
} from 'tc-ui-toolkit/lib/ScripturePane/helpers/lexiconHelpers';

/** English text for the localization keys, for apps that don't have them */
const DEFAULT_TEXT = {
  'lemma': 'Lemma:',
  'morphology': 'Morphology:',
  'strongs': 'Strongs:',
  'lexicon_popup.verse_sense': 'Listed for this verse',
  'lexicon_popup.other_senses': 'Other senses',
  'lexicon_popup.senses': 'Senses',
  'lexicon_popup.more_senses': 'and {{count}} more',
  'lexicon_popup.close': 'Close',
  'lexicon_popup.comment': 'UBS comment',
  'lexicon_popup.show_more': 'Show more',
  'lexicon_popup.show_less': 'Show less',
  'lexicon_popup.article': 'Background article',
  'lexicon_popup.click_word': 'Click the word to keep this open and read more',
};

const COMMENT_START_LENGTH = 300; // characters of a long comment that are shown at first
const COMMENT_MIN_HIDDEN = 50; // a comment is not shortened to hide less than this

/** translates a key with the app's translate function, or else uses the English text */
export function localize(translate, key, params = {}) {
  const text = translate && translate(key, params);

  if (text && text !== key) {
    return text;
  }
  return Object.keys(params).reduce(
    (result, name) => result.replace(`{{${name}}}`, params[name]),
    DEFAULT_TEXT[key] || key,
  );
}

/** gets the morphology of each part of a word, such as ['Noun, Common, Feminine'] */
function getMorphParts(morph, translate) {
  if (!morph) {
    return [];
  }
  return getMorphKeys(morph).map(keys => (
    keys.map(key => (key.startsWith('*') ? key.slice(1) : translate(key))).join(', ')
  ));
}

/** gets the parts of a word (Hebrew words can have prefixes and suffixes), with the main (longest) part first */
function getParts({ text, content, morph, strong, strongs }, lexiconData, translate) {
  const words = getWordParts(text || content);
  const morphs = getMorphParts(morph, translate);
  const strongsParts = getStrongsParts(strong || strongs);
  const count = Math.max(words.length, morphs.length, strongsParts.length); // they don't always agree
  const parts = Array.from({ length: count }, (_, i) => {
    const strongsPart = strongsParts[i] || '';
    const entryId = lexiconEntryIdFromStrongs(strongsPart);
    const entries = (lexiconData && lexiconData[lexiconIdFromStrongs(strongsPart)]) || {};
    return {
      word: words[i] || '',
      morph: morphs[i] || '',
      strongs: entryId ? strongsPart : '',
      gloss: entryId ? entries[entryId] : null,
    };
  });
  const mainIndex = parts.reduce((main, { word }, i) => (word.length > parts[main].word.length ? i : main), 0);
  return parts.length ? [parts[mainIndex], ...parts.filter((_, i) => i !== mainIndex)] : [];
}

/** true if the app's getLexiconData() gives the data that LexiconPopupContent needs for any part of the word */
export function hasLexiconPopupData(lexiconData) {
  return Object.values(lexiconData || {}).some(entries => Object.values(entries || {}).some(gloss => gloss && gloss.popup));
}

/** the start of a long comment, up to the end of a word, or the whole comment if it is not long */
export function getCommentStart(comment) {
  if (comment.length <= COMMENT_START_LENGTH + COMMENT_MIN_HIDDEN) {
    return comment;
  }
  return `${comment.slice(0, COMMENT_START_LENGTH + 1).replace(/\s+\S*$/, '').slice(0, COMMENT_START_LENGTH)}…`;
}

/**
 * The comment on the sense for the verse, and links to its background articles. There are buttons only while the popup
 * is kept open, since otherwise it closes when the mouse leaves it.
 */
function SenseDetails({
  comment = '', articles = [], onOpenArticle, isPinned, onClose, translate, classes,
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const commentStart = getCommentStart(comment);
  const isLong = commentStart !== comment;
  const canPin = isPinned !== undefined;
  const shownArticles = canPin && onOpenArticle ? articles : [];
  const getArticleLabel = index => (
    `${translate('lexicon_popup.article')}${shownArticles.length > 1 ? ` ${index + 1}` : ''}`
  );

  const openArticle = (path) => {
    onOpenArticle(path);
    onClose && onClose(); // so that it doesn't cover the article
  };

  return (
    <>
      {comment && (
        <div className={classes.comment} data-test='lexicon-comment'>
          <div className={classes.heading}>{translate('lexicon_popup.comment')}</div>
          <span>{isExpanded ? comment : commentStart}</span>
          {isLong && isPinned && ' '}
          {isLong && isPinned && (
            <button type='button' className={classes.link} aria-expanded={isExpanded} onClick={() => setIsExpanded(!isExpanded)}>
              {translate(isExpanded ? 'lexicon_popup.show_less' : 'lexicon_popup.show_more')}
            </button>
          )}
        </div>
      )}
      {!!shownArticles.length && (
        <div className={classes.articles} data-test='lexicon-articles'>
          {shownArticles.map((path, index) => (isPinned ? (
            <button type='button' key={path} className={classes.link} onClick={() => openArticle(path)}>
              {getArticleLabel(index)}
            </button>
          ) : <span key={path} className={classes.article}>{getArticleLabel(index)}</span>))}
        </div>
      )}
      {isPinned === false && (isLong || !!shownArticles.length) && (
        <div className={classes.more}>{translate('lexicon_popup.click_word')}</div>
      )}
    </>
  );
}

function Sense({ glosses, topic, lemma, classes }) {
  return (
    <>
      {lemma && <bdi className={classes.original}>{lemma} </bdi>}
      <span>{glosses}</span>
      {topic && <span className={classes.topic}> · {topic}</span>}
    </>
  );
}

/**
 * What the lexicon popup shows for an original language word: its details, the sense that the lexicon lists for the
 * verse, and its other senses.
 */
function LexiconPopupContent({
  wordObject, lexiconData, translate, isPinned, onClose,
}) {
  const classes = useStyles();
  const translate_ = (key, params) => localize(translate, key, params);
  const parts = getParts(wordObject, lexiconData, translate_);

  return parts.map(({ word, morph, strongs, gloss }, index) => {
    const {
      lemma, partOfSpeech, brief, verseSense, otherSenses = [], hiddenSensesCount, source, onOpenArticle,
      text = gloss && gloss.long, // a part without popup data, such as a message that its gloss is not loaded
    } = (gloss && gloss.popup) || {};
    // the short gloss is often the same as one of the senses
    const isBriefListed = [verseSense, ...otherSenses].some(sense => sense && !sense.lemma && sense.glosses === brief);
    const shownBrief = isBriefListed ? '' : brief;
    const shownLemma = lemma || (index === 0 ? wordObject.lemma : '');

    return (
      <div key={index} className={index ? `${classes.part} ${classes.nextPart}` : classes.part}>
        <div>
          <bdi className={classes.word}>{word}</bdi>
          <em>
            {shownBrief && <strong>{shownBrief}</strong>}
            {shownBrief && partOfSpeech && ' · '}
            {partOfSpeech}
          </em>
        </div>
        {strongs && shownLemma && (
          <div><strong>{translate_('lemma')}</strong> <bdi className={classes.original}>{shownLemma}</bdi></div>
        )}
        {morph && <div className={classes.small}><strong>{translate_('morphology')}</strong> {morph}</div>}
        {strongs && <div className={classes.small}><strong>{translate_('strongs')}</strong> {strongs}</div>}
        {verseSense && (
          <div className={classes.verseSense} data-test='lexicon-verse-sense'>
            <div className={classes.heading}>{translate_('lexicon_popup.verse_sense')}</div>
            <strong><Sense {...verseSense} classes={classes} /></strong>
            {verseSense.definition && <div>{verseSense.definition}</div>}
            <SenseDetails
              comment={verseSense.comment}
              articles={verseSense.articles}
              onOpenArticle={onOpenArticle}
              isPinned={isPinned}
              onClose={onClose}
              translate={translate_}
              classes={classes}
            />
          </div>
        )}
        {text && <div className={classes.section}>{text}</div>}
        {!!otherSenses.length && (
          <div className={classes.section} data-test='lexicon-other-senses'>
            <div className={classes.heading}>
              {translate_(verseSense ? 'lexicon_popup.other_senses' : 'lexicon_popup.senses')}
            </div>
            <ol className={classes.senses}>
              {otherSenses.map((sense, i) => <li key={i}><Sense {...sense} classes={classes} /></li>)}
            </ol>
            {!!hiddenSensesCount && (
              <div className={classes.more}>{translate_('lexicon_popup.more_senses', { count: hiddenSensesCount })}</div>
            )}
          </div>
        )}
        {source && <div className={classes.source}>{source}</div>}
      </div>
    );
  });
}

LexiconPopupContent.propTypes = {
  /** original language word */
  wordObject: PropTypes.shape({
    text: PropTypes.string,
    content: PropTypes.string,
    lemma: PropTypes.string,
    morph: PropTypes.string,
    strong: PropTypes.string,
  }).isRequired,
  /**
   * `{ [lexiconId]: { [entryId]: gloss } }`, where gloss.popup is `{ lemma, partOfSpeech, brief, text, verseSense,
   * otherSenses, hiddenSensesCount, source, onOpenArticle }`. verseSense is `{ glosses, topic, definition, comment,
   * articles }` or null, and otherSenses is an array of `{ glosses, topic, lemma }`. articles has the paths of background
   * articles, and onOpenArticle(path) opens one. comment, articles and onOpenArticle are optional.
   */
  lexiconData: PropTypes.object.isRequired,
  /** optional function for localization */
  translate: PropTypes.func,
  /**
   * true while the popup is kept open, so that it can have buttons; false if a click on the word would keep it open. Leave
   * it out for a popup that can't be kept open: a long comment is then shortened, and articles are not shown.
   */
  isPinned: PropTypes.bool,
  /** optional function to close the popup, called after opening an article */
  onClose: PropTypes.func,
};

const ORIGINAL_FONTS = 'Ezra, "Noto Sans"'; // Ezra has only the Hebrew characters, so Greek is shown in Noto Sans
const SECONDARY_COLOR = '#424242'; // the theme's secondary text color is too light to read easily at these sizes

const useStyles = makeStyles((theme) => ({
  part: { fontSize: '1.05rem' },
  word: { fontFamily: ORIGINAL_FONTS, fontSize: '1.6em', fontWeight: 'bold', marginRight: 10 },
  original: { fontFamily: ORIGINAL_FONTS, fontSize: '1.2em' },
  small: { fontSize: '0.9em' },
  heading: { fontSize: '0.85em', fontWeight: 'bold' },
  topic: { color: SECONDARY_COLOR, fontWeight: 'normal' },
  verseSense: {
    backgroundColor: 'rgba(49, 173, 227, 0.1)',
    borderLeft: '3px solid #31ADE3',
    marginTop: 8,
    padding: '4px 8px',
  },
  comment: { marginTop: 6, whiteSpace: 'pre-line' }, // comments can have several paragraphs
  articles: { marginTop: 6 },
  article: { marginRight: 12 },
  link: {
    background: 'none',
    border: 0,
    color: '#014263',
    cursor: 'pointer',
    font: 'inherit',
    margin: '0 12px 0 0',
    padding: 0,
    textDecoration: 'underline',
  },
  section: { marginTop: 8 },
  senses: { margin: 0, paddingLeft: '1.6em' },
  more: { color: SECONDARY_COLOR, fontSize: '0.9em' },
  source: { color: SECONDARY_COLOR, fontSize: '0.8em', marginTop: 8 },
  nextPart: { borderTop: `1px solid ${theme.palette.divider}`, marginTop: 8, paddingTop: 4 },
}));

export default LexiconPopupContent;
