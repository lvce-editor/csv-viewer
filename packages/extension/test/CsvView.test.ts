import { expect, test } from '@jest/globals'
import { view, viewId } from '../src/parts/CsvView/CsvView.ts'

test('registers the CSV virtual DOM view', () => {
  expect(view.id).toBe(viewId)
  expect(view.kind).toBe('virtualDom')
  expect(view.eventListeners).toEqual([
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
  ])
})
