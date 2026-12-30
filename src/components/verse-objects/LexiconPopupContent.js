import React from 'react';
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
};

function localize(translate, key, params = {}) {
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
function LexiconPopupContent({ wordObject, lexiconData, translate }) {
  const classes = useStyles();
  const translate_ = (key, params) => localize(translate, key, params);
  const parts = getParts(wordObject, lexiconData, translate_);

  return parts.map(({ word, morph, strongs, gloss }, index) => {
    const {
      lemma, partOfSpeech, brief, verseSense, otherSenses = [], hiddenSensesCount, source,
      text = gloss && gloss.long, // a part without popup data, such as a message that its gloss is not loaded
    } = (gloss && gloss.popup) || {};
    // the short gloss is often the same as one of the senses
    const isBriefListed = [verseSense, ...otherSenses].some(sense => sense && !sense.lemma && sense.glosses === brief);
    const shownLemma = lemma || (index === 0 ? wordObject.lemma : '');

    return (
      <div key={index} className={index ? `${classes.part} ${classes.nextPart}` : classes.part}>
        <div>
          <bdi className={classes.word}>{word}</bdi>
          {strongs && shownLemma && (
            <span className={classes.lemma}>
              {translate_('lemma')} <bdi className={classes.original}>{shownLemma}</bdi>
            </span>
          )}
          {partOfSpeech && <em className={classes.partOfSpeech}>{partOfSpeech}</em>}
        </div>
        {brief && !isBriefListed && <div className={classes.brief}>{brief}</div>}
        {morph && <div className={classes.small}><strong>{translate_('morphology')}</strong> {morph}</div>}
        {strongs && <div className={classes.small}><strong>{translate_('strongs')}</strong> {strongs}</div>}
        {verseSense && (
          <div className={classes.verseSense} data-test='lexicon-verse-sense'>
            <div className={classes.heading}>{translate_('lexicon_popup.verse_sense')}</div>
            <strong><Sense {...verseSense} classes={classes} /></strong>
            {verseSense.definition && <div>{verseSense.definition}</div>}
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
              <div className={classes.small}>{translate_('lexicon_popup.more_senses', { count: hiddenSensesCount })}</div>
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
   * otherSenses, hiddenSensesCount, source }`. verseSense is `{ glosses, topic, definition }` or null, and otherSenses
   * is an array of `{ glosses, topic, lemma }`.
   */
  lexiconData: PropTypes.object.isRequired,
  /** optional function for localization */
  translate: PropTypes.func,
};

const ORIGINAL_FONTS = 'Ezra, "Noto Sans"'; // Ezra has only the Hebrew characters, so Greek is shown in Noto Sans

const useStyles = makeStyles((theme) => ({
  part: { fontSize: '1.05rem' },
  word: { fontFamily: ORIGINAL_FONTS, fontSize: '1.6em', fontWeight: 'bold', marginRight: 10 },
  original: { fontFamily: ORIGINAL_FONTS, fontSize: '1.2em' },
  lemma: { marginRight: 10 },
  partOfSpeech: { color: theme.palette.text.secondary },
  brief: { fontWeight: 'bold' },
  small: { color: theme.palette.text.secondary, fontSize: '0.9em' },
  heading: { color: theme.palette.text.secondary, fontSize: '0.85em', fontWeight: 'bold' },
  topic: { color: theme.palette.text.secondary, fontWeight: 'normal' },
  verseSense: {
    backgroundColor: 'rgba(49, 173, 227, 0.1)',
    borderLeft: '3px solid #31ADE3',
    marginTop: 8,
    padding: '4px 8px',
  },
  section: { marginTop: 8 },
  senses: { margin: 0, paddingLeft: '1.6em' },
  source: { color: theme.palette.text.secondary, fontSize: '0.8em', marginTop: 8 },
  nextPart: { borderTop: `1px solid ${theme.palette.divider}`, marginTop: 8, paddingTop: 4 },
}));

export default LexiconPopupContent;
