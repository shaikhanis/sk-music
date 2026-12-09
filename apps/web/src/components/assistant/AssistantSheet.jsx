import { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Modal } from '../ui/Modal.jsx';
import { AssistantConsole } from './AssistantConsole.jsx';
import { uiActions } from '../../features/ui/uiSlice.js';

/** Quick-launch SK AI from anywhere, without leaving the current page. */
export default function AssistantSheet() {
  const dispatch = useDispatch();
  const open = useSelector((s) => s.ui.assistantOpen);
  const close = useCallback(() => dispatch(uiActions.setAssistantOpen(false)), [dispatch]);
  return (
    <Modal open={open} onClose={close} title="SK AI" description="Tell me what you feel like hearing." variant="sheet" className="sk-assistant-sheet">
      <AssistantConsole compact autoFocus />
    </Modal>
  );
}
