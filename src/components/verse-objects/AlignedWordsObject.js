import React, { useState, useContext, useRef } from 'react';
import PropTypes from 'prop-types';
import { makeStyles } from '@material-ui/core/styles';
import { Tooltip } from '@material-ui/core';

// TRICKY - importing from direct path gets around exported css styles which crashes nextjs
import { lookupStrongsNumbers } from 'tc-ui-toolkit/lib/ScripturePane/helpers/lexiconHelpers';
import { default as WordLexiconDetails } from 'tc-ui-toolkit/lib/WordLexiconDetails/index';

import { SelectionsContext } from '../selections/Selections.context';
import { WordObject, OriginalWordObject } from '.';
import LexiconPopupContent, { hasLexiconPopupData } from './LexiconPopupContent';

const intervalBeforePopup = 500;  // delay 1/2 sec. before showing popup

/**
 * The lexicon details of an original language word. It is rendered only while the popup is open, so the lookup uses the
 * lexicon data loaded by then.
 */
function LexiconDetails({
  wordObject,
  verseKey,
  getLexiconData,
  translate,
}) {
  let message = null;

  if (getLexiconData) {
    const strong = wordObject?.strong || wordObject?.strongs;

    if (strong) {
      const [chapter, verse] = verseKey?.split(':') || [];
      const lexiconData = lookupStrongsNumbers(strong, (lexiconId, entryId) => (
        getLexiconData(lexiconId, entryId, { chapter, verse })
      ));

      if (hasLexiconPopupData(lexiconData)) {
        return <LexiconPopupContent wordObject={wordObject} lexiconData={lexiconData} translate={translate} />;
      }

      if (lexiconData) {
        return (
          <WordLexiconDetails
            lexiconData={lexiconData}
            wordObject={wordObject}
            translate={translate || translate_}
            isHebrew={!!lexiconData['uhl']}
          />
        );
      }
    }
    message = `Lexicon Data not found !`;
  }

  // show basic word data if getLexiconData not defined
  return <OriginalWordObject verseObject={wordObject} message={message}/>;
}

LexiconDetails.propTypes = {
  wordObject: PropTypes.object.isRequired,
  verseKey: PropTypes.string,
  getLexiconData: PropTypes.func,
  translate: PropTypes.func,
};

function AlignedWordsObject({
  children,
  verseKey,
  originalWords,
  disableWordPopover,
  getLexiconData,
  translate,
}) {
  const classes = useStyles();
  const [isOpen, setIsOpen] = useState(false);
  const isPressed = useRef(false); // true after a mouse button is pressed on the word, until the mouse enters it again

  const handleMouseEnter = (event) => {
    isPressed.current = !!event.buttons; // buttons are depressed when dragging (i.e. selecting text)
  };

  const handleMouseDown = () => { // don't cover the text while it is being selected
    isPressed.current = true;
    setIsOpen(false);
  };

  const handleOpen = () => {
    if (!isPressed.current) {
      setIsOpen(true);
    }
  };

  const handleClose = () => {
    setIsOpen(false);
  };

  let selected;
  const _selectionsContext = useContext(SelectionsContext);

  if (_selectionsContext) {
    const {
      state: {
        allQuoteWordsFound,
        selections
      },
      actions: { areSelected, addSelections, removeSelections },
    } = _selectionsContext;
    selected = areSelected(originalWords, verseKey);
  }

  const words = children.map((verseObject, index) => (
    <span
      data-test="aligned-word-object"
      data-testselected={selected}
      key={index}
      className={selected ? classes.selected : undefined}
    >
      <WordObject
        verseObject={verseObject}
        disableWordPopover={disableWordPopover}
        getLexiconData={getLexiconData}
      />
    </span>
  ));

  let component = words;

  if (!disableWordPopover) {
    component = (
      <Tooltip
        title={originalWords.map((wordObject, index) => (
          <LexiconDetails
            key={index}
            wordObject={wordObject}
            verseKey={verseKey}
            getLexiconData={getLexiconData}
            translate={translate}
          />
        ))}
        open={isOpen}
        onOpen={handleOpen}
        onClose={handleClose}
        enterDelay={intervalBeforePopup}
        enterNextDelay={intervalBeforePopup}
        placement="top"
        interactive // keeps the popup open while the mouse is over it, so that it can be scrolled
        classes={{ tooltip: classes.tooltip }}
      >
        <span
          aria-haspopup="true"
          onMouseEnter={handleMouseEnter}
          onMouseDown={handleMouseDown}
          className={isOpen ? classes.open : classes.closed}
        >
          {words}
        </span>
      </Tooltip>
    );
  }

  return <>{component}</>;
}

AlignedWordsObject.propTypes = {
  children: PropTypes.arrayOf(PropTypes.object).isRequired,
  originalWords: PropTypes.arrayOf(PropTypes.object),
  /** disable popovers for aligned and original language words */
  disableWordPopover: PropTypes.bool,
  /**
   * optional function to lookup lexicon data: (lexiconId, entryId, { chapter, verse }) => { [lexiconId]: { [entryId]: gloss } }.
   * If a gloss has `popup`, it is shown by LexiconPopupContent.
   */
  getLexiconData: PropTypes.func,
  /** optional function for localization */
  translate: PropTypes.func,
};

const useStyles = makeStyles((theme) => ({
  open: { backgroundColor: 'lightgoldenrodyellow' },
  closed: {},
  tooltip: {
    backgroundColor: theme.palette.background.paper,
    color: theme.palette.text.primary,
    border: `1px solid ${theme.palette.divider}`,
    boxShadow: theme.shadows[3],
    maxWidth: 460,
    // the popup flips below the word if there is no room above it. At just under half the window, a long entry always
    // fits on one of the sides, and the rest of it can be scrolled to.
    boxSizing: 'border-box',
    maxHeight: 'calc(50vh - 48px)',
    overflowY: 'auto',
    fontSize: '0.9rem',
    fontWeight: 'normal',
    lineHeight: 1.4,
    padding: theme.spacing(1.5),
    // macOS hides scroll bars until the user scrolls; one with its own style is always shown (when the content
    // overflows). TRICKY - don't set scrollbar-width or scrollbar-color: Chrome then ignores these.
    '&::-webkit-scrollbar': { width: 10 },
    '&::-webkit-scrollbar-track': { backgroundColor: theme.palette.grey[200], borderRadius: 5 },
    '&::-webkit-scrollbar-thumb': { backgroundColor: theme.palette.grey[500], borderRadius: 5 },
  },
  selected: { backgroundColor: 'yellow' },
}));

// fallback translate function
function translate_(key) {
  return key;
}

export default AlignedWordsObject;
