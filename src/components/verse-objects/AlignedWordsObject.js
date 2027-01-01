import React, {
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import PropTypes from 'prop-types';
import { makeStyles } from '@material-ui/core/styles';
import { IconButton, Tooltip } from '@material-ui/core';
import { Close } from '@material-ui/icons';

// TRICKY - importing from direct path gets around exported css styles which crashes nextjs
import { lookupStrongsNumbers } from 'tc-ui-toolkit/lib/ScripturePane/helpers/lexiconHelpers';
import { default as WordLexiconDetails } from 'tc-ui-toolkit/lib/WordLexiconDetails/index';

import { SelectionsContext } from '../selections/Selections.context';
import { WordObject, OriginalWordObject } from '.';
import LexiconPopupContent, { hasLexiconPopupData, localize } from './LexiconPopupContent';

const intervalBeforePopup = 500;  // delay 1/2 sec. before showing popup

// the popup that a click keeps open, as { current: <id> }; while there is one, hovering other words doesn't open theirs
const pinnedPopup = { current: null };

/**
 * The lexicon details of an original language word. It is rendered only while the popup is open, so the lookup uses the
 * lexicon data loaded by then.
 */
function LexiconDetails({
  wordObject,
  verseKey,
  getLexiconData,
  translate,
  isPinned,
  onClose,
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
        return (
          <LexiconPopupContent
            wordObject={wordObject}
            lexiconData={lexiconData}
            translate={translate}
            isPinned={isPinned}
            onClose={onClose}
          />
        );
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
  isPinned: PropTypes.bool,
  onClose: PropTypes.func,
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
  const [isPinned, setIsPinned] = useState(false); // true after a click on the word or popup, which keeps the popup open
  const wordRef = useRef(null);
  const popupRef = useRef(null);
  const isPressed = useRef(false); // true after a mouse button is pressed on the word, until the mouse enters it again

  const handleMouseEnter = (event) => {
    isPressed.current = !!event.buttons; // buttons are depressed when dragging (i.e. selecting text)
  };

  const handleMouseDown = () => { // don't cover the text while it is being selected
    isPressed.current = true;

    if (!isPinned) {
      setIsOpen(false);
    }
  };

  const closePopup = () => {
    setIsPinned(false);
    setIsOpen(false);
  };

  const keepOpen = () => {
    setIsPinned(true);
    setIsOpen(true);
  };

  const handleClick = () => { // keep the popup open, or close it if it was already kept open
    const isSelectingText = !!window.getSelection()?.toString();

    if (isPinned || isSelectingText) {
      closePopup();
    } else {
      keepOpen();
    }
  };

  const handleOpen = () => {
    if (!isPressed.current && !pinnedPopup.current) {
      setIsOpen(true);
    }
  };

  const handleClose = () => {
    if (!isPinned) {
      setIsOpen(false);
    }
  };

  // close a pinned popup with Escape, or a click outside of it
  useEffect(() => {
    if (!isPinned) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        closePopup();
      }
    };

    const handleOutsideMouseDown = ({ target }) => {
      const popup = popupRef.current?.closest('[role="tooltip"]'); // includes its padding and scroll bar

      if (!wordRef.current?.contains(target) && !popup?.contains(target)) {
        closePopup();
      }
    };

    pinnedPopup.current = popupRef;
    // capture, so that these are called even if the event is stopped
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('mousedown', handleOutsideMouseDown, true);

    return () => {
      if (pinnedPopup.current === popupRef) { // TRICKY - another word may have been pinned already
        pinnedPopup.current = null;
      }
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('mousedown', handleOutsideMouseDown, true);
    };
  }, [isPinned]);

  // TRICKY - when the verse changes, this component can be reused for a word of the new verse
  const wordKey = [verseKey, ...(originalWords || []).map(({ text, content, strong }) => `${text || content} ${strong}`)].join('|');

  useEffect(() => {
    closePopup();
  }, [wordKey]);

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
        title={(
          <div ref={popupRef}>
            {isPinned && (
              <IconButton
                size="small"
                onClick={closePopup}
                aria-label={localize(translate, 'lexicon_popup.close')}
                className={classes.close}
              >
                <Close fontSize="small" />
              </IconButton>
            )}
            {originalWords.map((wordObject, index) => (
              <LexiconDetails
                key={index}
                wordObject={wordObject}
                verseKey={verseKey}
                getLexiconData={getLexiconData}
                translate={translate}
                isPinned={isPinned}
                onClose={closePopup}
              />
            ))}
          </div>
        )}
        open={isOpen}
        onOpen={handleOpen}
        onClose={handleClose}
        enterDelay={intervalBeforePopup}
        enterNextDelay={intervalBeforePopup}
        placement="top"
        PopperProps={{
          // TRICKY - capture, so that this is before the click of a button in the popup that closes it
          onClickCapture: keepOpen,
          onClick: event => event.stopPropagation(),
        }}
        interactive // keeps the popup open while the mouse is over it, so that it can be scrolled
        classes={{ tooltip: classes.tooltip }}
      >
        <span
          ref={wordRef}
          aria-haspopup="true"
          onClick={handleClick}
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
  open: { backgroundColor: 'lightgoldenrodyellow', cursor: 'pointer' },
  closed: {},
  close: { float: 'right', position: 'sticky', top: 0 }, // stays in view when the popup is scrolled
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
