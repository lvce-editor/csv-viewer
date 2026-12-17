import type { InstanceView } from '@lvce-editor/api'
import type { CsvViewState } from '../CsvViewState/CsvViewState.ts'
import { createInstance, type CsvViewInstance } from '../CreateInstance/CreateInstance.ts'

export const viewId = 'builtin.csv-viewer'

export const view: InstanceView<CsvViewInstance, CsvViewState> = {
  create: createInstance,
  eventListeners: [
    // eslint-disable-next-line virtual-dom/require-event-listener-options -- handleWheel scrolls the grid itself, so preventDefault must cancel native wheel scrolling; a passive listener would ignore it.
    {
      name: 'handleWheel',
      params: ['handleWheel', 'event.deltaY'],
      preventDefault: true,
    },
    {
      name: 'handleScroll',
      params: [
        'handleScroll',
        'event.target.scrollTop',
        'event.target.clientHeight',
        'event.target.scrollLeft',
        'event.target.dataset.scrollRevision',
      ],
    },
    {
      name: 'handleDoubleClick',
      params: ['handleDoubleClick', 'event.target.name'],
      preventDefault: true,
    },
    {
      name: 'handleKeyDown',
      params: ['handleKeyDown', 'event.target.name', 'event.key', 'event.ctrlKey', 'event.metaKey', 'event.shiftKey'],
      preventDefault: true,
    },
    {
      name: 'handleEditorKeyDown',
      params: ['handleEditorKeyDown', 'event.target.name', 'event.key'],
    },
  ],
  getComponentState: (instance) => instance.getComponentState(),
  id: viewId,
  kind: 'virtualDom',
  setComponentState: (instance, state) => instance.setComponentState(state),
  title: 'CSV Viewer',
}
