import type { ViewContext } from '@lvce-editor/api'
import { expect, jest, test } from '@jest/globals'
import { validate, VirtualDomElements } from '@lvce-editor/virtual-dom-worker'
import { createInstanceWithReadFile } from '../src/parts/CreateInstance/CreateInstance.ts'

const createContext = (state?: unknown, uri = '/test.csv'): ViewContext & { readonly uri: string } => {
  return {
    requestRerender: jest.fn(async () => {}),
    showContextMenu: jest.fn(async () => {}),
    state,
    uid: 1,
    uri,
    viewId: 'builtin.csv-viewer',
  }
}

test('reads the file and renders its table', async () => {
  const readFile = jest.fn(async () => 'key,value\na,1')
  const instance = await createInstanceWithReadFile(createContext(), readFile)
  const dom = await instance.render()
  expect(readFile).toHaveBeenCalledWith('file:///test.csv')
  expect(validate(dom)).toBe(true)
  expect(dom).toContainEqual(expect.objectContaining({ className: 'Table', type: VirtualDomElements.Div }))
  expect(dom).toContainEqual(expect.objectContaining({ name: 'cell:0:1' }))
})

test('preserves file uris when reading the file', async () => {
  const readFile = jest.fn(async () => 'key,value\na,1')
  await createInstanceWithReadFile(createContext(undefined, 'file:///test.csv'), readFile)
  expect(readFile).toHaveBeenCalledWith('file:///test.csv')
})

test('edits a cell directly in the isolated view instance', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'key\na')
  instance.handleDoubleClick('cell:0:1')
  expect(instance.render()).toContainEqual(expect.objectContaining({ name: 'cellEditor', value: 'a' }))
  instance.handleEvent?.({ name: 'cellEditor', type: 'input', value: 'b' })
  instance.handleKeyDown('cellEditor', 'Enter')
  expect(instance.render()).toContainEqual(expect.objectContaining({ text: 'b' }))
  expect(instance.renderFocus()).toBe('[id="cell:0:1"]')
})

test('starts editing the focused cell with Enter', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'name,quantity\nApple,10')
  instance.handleKeyDown('cell:0:2', 'Enter')
  expect(instance.getComponentState().textArea).toBe(true)
  expect(instance.getComponentState().value).toBe('10')
  expect(instance.render()).toContainEqual(expect.objectContaining({ name: 'cellEditor', value: '10' }))
  expect(instance.renderFocus()).toBe('[name="cellEditor"]')
})

test('starts editing the focused cell with Space', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'name,quantity\nApple,10')
  instance.handleKeyDown('cell:0:2', ' ')
  expect(instance.getComponentState()).toMatchObject({
    columnIndex: 2,
    rowIndex: 0,
    textArea: true,
    value: '10',
  })
  expect(instance.render()).toContainEqual(expect.objectContaining({ name: 'cellEditor', value: '10' }))
  expect(instance.renderFocus()).toBe('[name="cellEditor"]')
})

test.each(['cell:0:0', 'cell:0:3', 'cell:4:1'])('does not edit non-data cell %s with Enter', async (name) => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'name,quantity\nApple,10')
  instance.handleKeyDown(name, 'Enter')
  expect(instance.getComponentState().textArea).toBe(false)
  expect(instance.render()).not.toContainEqual(expect.objectContaining({ name: 'cellEditor' }))
})

test('renders a complete editable row for a header-only CSV and preserves neighboring fields', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'name,quantity,note\n')
  expect(instance.getComponentState().cells).toStrictEqual([])
  for (const name of ['cell:0:1', 'cell:0:2', 'cell:0:3']) {
    expect(instance.render()).toContainEqual(expect.objectContaining({ name }))
  }

  instance.handleDoubleClick('cell:0:1')
  instance.handleEvent?.({ name: 'cellEditor', type: 'input', value: 'Apple' })
  instance.handleKeyDown('cellEditor', 'Enter')
  instance.handleDoubleClick('cell:0:2')
  instance.handleEvent?.({ name: 'cellEditor', type: 'input', value: '4' })
  instance.handleKeyDown('cellEditor', 'Enter')
  expect(instance.getComponentState().cells).toStrictEqual([['Apple', '4', '']])
})

test('supports empty CSVs and repeated row and column insertion', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => '')
  expect(instance.render()).toContainEqual(expect.objectContaining({ name: 'cell:0:1' }))
  instance.handleEvent?.({ name: 'addColumn', type: 'click' })
  expect(instance.getComponentState().header).toStrictEqual(['Column 1', 'Column 2'])
  expect(instance.getComponentState().cells).toStrictEqual([])
  instance.handleEvent?.({ name: 'addRow', type: 'click' })
  instance.handleEvent?.({ name: 'addRow', type: 'click' })
  expect(instance.getComponentState().cells).toStrictEqual([
    ['', ''],
    ['', ''],
  ])
  expect(instance.render()).toContainEqual(expect.objectContaining({ name: 'cell:1:2' }))
})

test('opens a cell context menu at the pointer and captures the clicked cell', async () => {
  const context = createContext()
  const instance = await createInstanceWithReadFile(context, async () => 'name,quantity\nApple,10\nPear,20')
  instance.handleEvent?.({ name: 'cell:1:2', type: 'click' })

  await instance.handleEvent?.({ name: 'cell:0:1', type: 'contextmenu', x: 40, y: 60 })

  expect(context.showContextMenu).toHaveBeenCalledWith('csvViewer.cellContextMenu', 40, 60)
  expect(instance.getMenuEntries?.('csvViewer.cellContextMenu')).toStrictEqual([
    expect.objectContaining({ id: 'addRowBelow', label: 'Add row below' }),
    expect.objectContaining({ id: 'addColumnRight', label: 'Add column right' }),
  ])
  instance.handleAddRowBelow()
  expect(instance.getComponentState().cells).toStrictEqual([
    ['Apple', '10'],
    ['', ''],
    ['Pear', '20'],
  ])
  expect(instance.renderFocus()).toBe('[id="cell:1:1"]')
})

test('inserts context menu columns after the target, including at the last column', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'name,quantity\nApple,10\nPear,20')
  await instance.handleContextMenu({ name: 'cell:0:1', type: 'contextmenu', x: 40, y: 60 })
  instance.handleAddColumnRight()
  expect(instance.getComponentState().header).toStrictEqual(['name', 'Column 3', 'quantity'])
  expect(instance.getComponentState().cells).toStrictEqual([
    ['Apple', '', '10'],
    ['Pear', '', '20'],
  ])

  await instance.handleContextMenu({ name: 'cell:1:3', type: 'contextmenu', x: 280, y: 80 })
  instance.handleAddColumnRight()
  expect(instance.getComponentState().header).toStrictEqual(['name', 'Column 3', 'quantity', 'Column 4'])
  expect(instance.getComponentState().cells[1]).toStrictEqual(['Pear', '', '20', ''])
})

test('dismissing a cell context menu leaves the CSV unchanged', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'name\nApple')
  await instance.handleContextMenu({ name: 'cell:0:1', type: 'contextmenu', x: 40, y: 60 })
  expect(instance.getComponentState().cells).toStrictEqual([['Apple']])
  expect(instance.isDirty()).toBe(false)
})

test('pads ragged rows to the widest existing row before extending columns', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'name,quantity,note\nApple,4\nPear,2,ripe,extra')
  expect(instance.getComponentState().header).toStrictEqual(['name', 'quantity', 'note', ''])
  expect(instance.getComponentState().cells).toStrictEqual([
    ['Apple', '4', '', ''],
    ['Pear', '2', 'ripe', 'extra'],
  ])
  instance.handleEvent?.({ name: 'addColumn', type: 'click' })
  expect(instance.getComponentState().cells).toStrictEqual([
    ['Apple', '4', '', '', ''],
    ['Pear', '2', 'ripe', 'extra', ''],
  ])
})

const repeatCsv = 'name,quantity,note\nApple,10,red\nPear,20,green\nPlum,30,purple\n'

const commitCellEdit = (instance: Awaited<ReturnType<typeof createInstanceWithReadFile>>, name: string, value: string): void => {
  instance.handleDoubleClick(name)
  instance.handleEvent?.({ name: 'cellEditor', type: 'input', value })
  instance.handleEditorKeyDown('cellEditor', 'Enter')
}

test('undoes committed cell edits in reverse order and preserves the other cells', async () => {
  const write = jest.fn(async () => {})
  const instance = await createInstanceWithReadFile(createContext(), async () => repeatCsv, write)
  commitCellEdit(instance, 'cell:0:1', 'Apricot')
  commitCellEdit(instance, 'cell:0:2', '17')
  expect(instance.getComponentState().cells).toStrictEqual([
    ['Apricot', '17', 'red'],
    ['Pear', '20', 'green'],
    ['Plum', '30', 'purple'],
  ])

  instance.handleKeyDown('cell:0:2', 'z', true, false, false)
  expect(instance.getComponentState().cells).toStrictEqual([
    ['Apricot', '10', 'red'],
    ['Pear', '20', 'green'],
    ['Plum', '30', 'purple'],
  ])
  expect(instance.renderFocus()).toBe('[id="cell:0:2"]')

  instance.handleKeyDown('cell:0:2', 'z', false, true, false)
  expect(instance.getComponentState().cells).toStrictEqual([
    ['Apple', '10', 'red'],
    ['Pear', '20', 'green'],
    ['Plum', '30', 'purple'],
  ])
  expect(instance.getComponentState()).toMatchObject({ columnIndex: 1, rowIndex: 0, textArea: false })
  expect(instance.renderFocus()).toBe('[id="cell:0:1"]')
  expect(instance.isDirty()).toBe(false)
  await instance.save()
  expect(write).not.toHaveBeenCalled()

  instance.handleKeyDown('cell:0:1', 'z', true, false, false)
  expect(instance.getComponentState().cells[0]).toStrictEqual(['Apple', '10', 'red'])
})

test('redoes undone cell edits and clears redo history after a new edit', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => repeatCsv)
  commitCellEdit(instance, 'cell:0:1', 'Apricot')
  commitCellEdit(instance, 'cell:0:2', '17')
  instance.handleKeyDown('cell:0:2', 'z', true, false, false)
  instance.handleKeyDown('cell:0:2', 'z', true, false, false)
  expect(instance.getComponentState().cells[0]).toStrictEqual(['Apple', '10', 'red'])

  instance.handleKeyDown('cell:0:1', 'Z', true, false, true)
  expect(instance.getComponentState().cells[0]).toStrictEqual(['Apricot', '10', 'red'])
  expect(instance.renderFocus()).toBe('[id="cell:0:1"]')
  instance.handleKeyDown('cell:0:1', 'y', true, false, false)
  expect(instance.getComponentState().cells[0]).toStrictEqual(['Apricot', '17', 'red'])
  expect(instance.isDirty()).toBe(true)

  instance.handleKeyDown('cell:0:2', 'z', true, false, false)
  commitCellEdit(instance, 'cell:1:1', 'Peach')
  instance.handleKeyDown('cell:1:1', 'y', true, false, false)
  expect(instance.getComponentState().cells).toStrictEqual([
    ['Apricot', '10', 'red'],
    ['Peach', '20', 'green'],
    ['Plum', '30', 'purple'],
  ])
})

test('does not add undo history for canceled or unchanged edits', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => repeatCsv)
  commitCellEdit(instance, 'cell:0:1', 'Apricot')
  instance.handleDoubleClick('cell:1:1')
  instance.handleEvent?.({ name: 'cellEditor', type: 'input', value: 'discarded' })
  instance.handleEditorKeyDown('cellEditor', 'Escape')
  expect(instance.getComponentState().cells[1]).toStrictEqual(['Pear', '20', 'green'])
  instance.handleDoubleClick('cell:2:1')
  instance.handleEditorKeyDown('cellEditor', 'Enter')

  instance.handleKeyDown('cell:2:1', 'z', true, false, false)
  expect(instance.getComponentState().cells).toStrictEqual([
    ['Apple', '10', 'red'],
    ['Pear', '20', 'green'],
    ['Plum', '30', 'purple'],
  ])
  expect(instance.renderFocus()).toBe('[id="cell:0:1"]')
})

test('undoes cleared cells and inserted rows and columns', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => repeatCsv)
  instance.handleKeyDown('cell:1:2', 'Delete')
  instance.handleEvent?.({ name: 'addRow', type: 'click' })
  instance.handleEvent?.({ name: 'addColumn', type: 'click' })
  expect(instance.getComponentState().header).toStrictEqual(['name', 'quantity', 'note', 'Column 4'])
  expect(instance.getComponentState().cells).toHaveLength(4)

  instance.handleKeyDown('cell:3:4', 'z', true, false, false)
  expect(instance.getComponentState().header).toStrictEqual(['name', 'quantity', 'note'])
  expect(instance.getComponentState().cells).toHaveLength(4)
  instance.handleKeyDown('cell:3:1', 'z', true, false, false)
  expect(instance.getComponentState().cells).toHaveLength(3)
  expect(instance.renderFocus()).toBe('[id="cell:2:1"]')
  instance.handleKeyDown('cell:2:1', 'z', true, false, false)
  expect(instance.getComponentState().cells[1]).toStrictEqual(['Pear', '20', 'green'])
  expect(instance.isDirty()).toBe(false)
})

test('ignores undo shortcuts without a modifier and while editing text', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => repeatCsv)
  commitCellEdit(instance, 'cell:0:1', 'Apricot')
  instance.handleKeyDown('cell:0:1', 'z', false, false, false)
  instance.handleDoubleClick('cell:0:1')
  instance.handleEditorKeyDown('cellEditor', 'z')
  expect(instance.getComponentState()).toMatchObject({ textArea: true, value: 'Apricot' })
  expect(instance.getComponentState().cells[0]).toStrictEqual(['Apricot', '10', 'red'])
})

test('keeps undo history isolated between view instances', async () => {
  const first = await createInstanceWithReadFile(createContext(), async () => repeatCsv)
  const second = await createInstanceWithReadFile(createContext(), async () => repeatCsv)
  commitCellEdit(first, 'cell:0:1', 'Apricot')
  second.handleKeyDown('cell:0:1', 'z', true, false, false)
  expect(second.getComponentState().cells[0]).toStrictEqual(['Apple', '10', 'red'])
  expect(first.getComponentState().cells[0]).toStrictEqual(['Apricot', '10', 'red'])
  first.handleKeyDown('cell:0:1', 'z', true, false, false)
  expect(first.getComponentState().cells[0]).toStrictEqual(['Apple', '10', 'red'])
})

test('cancels editing and preserves the old value', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'key\na')
  instance.handleDoubleClick('cell:0:1')
  instance.handleEvent?.({ name: 'cellEditor', type: 'input', value: 'b' })
  instance.handleKeyDown('cellEditor', 'Escape')
  expect(instance.render()).toContainEqual(expect.objectContaining({ text: 'a' }))
  expect(instance.render()).not.toContainEqual(expect.objectContaining({ name: 'cellEditor' }))
})

test('moves focus with arrow keys', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'a,b\n1,2\n3,4')
  instance.handleKeyDown('cell:0:1', 'ArrowRight')
  expect(instance.renderFocus()).toBe('[id="cell:0:2"]')
  instance.handleKeyDown('cell:0:2', 'ArrowDown')
  expect(instance.renderFocus()).toBe('[id="cell:1:2"]')
})

test.each(['Backspace', 'Delete'])('clears only the selected data cell with %s', async (key) => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'name,quantity,note\nApple,10,red\nPear,20,green')
  instance.handleEvent?.({ name: 'cell:0:2', type: 'click' })
  instance.handleKeyDown('cell:0:2', key)
  expect(instance.getComponentState().cells).toStrictEqual([
    ['Apple', '', 'red'],
    ['Pear', '20', 'green'],
  ])
  expect(instance.renderFocus()).toBe('[id="cell:0:2"]')
  instance.handleKeyDown('cell:0:2', key)
  expect(instance.getComponentState().cells).toStrictEqual([
    ['Apple', '', 'red'],
    ['Pear', '20', 'green'],
  ])
})

test('does not clear row headings, headers, invalid cells, or text while editing', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'name,quantity\nApple,10')
  instance.handleKeyDown('cell:0:0', 'Delete')
  instance.handleKeyDown('cell:4:1', 'Delete')
  expect(instance.getComponentState().cells).toStrictEqual([['Apple', '10']])
  instance.handleDoubleClick('cell:0:2')
  instance.handleKeyDown('cellEditor', 'Backspace')
  expect(instance.getComponentState().value).toBe('10')
  expect(instance.getComponentState().cells).toStrictEqual([['Apple', '10']])
})

test('scrolls keyboard focus into view', async () => {
  const lines = ['key', ...Array.from({ length: 100 }, (_, index) => 'row ' + index)]
  const instance = await createInstanceWithReadFile(createContext(), async () => lines.join('\n'))
  instance.handleKeyDown('cell:0:1', 'ArrowDown')
  instance.handleScroll(0, 40, 0)
  for (let rowIndex = 1; rowIndex <= 10; rowIndex++) {
    instance.handleKeyDown(`cell:${rowIndex - 1}:1`, 'ArrowDown')
  }
  expect(instance.getComponentState().rowIndex).toBe(10)
  expect(instance.getComponentState().scrollTop).toBeGreaterThan(0)
  expect(instance.renderScrollPosition()).toStrictEqual(['.ScrollContainer', instance.getComponentState().scrollTop])
  expect(instance.renderScrollPosition()).toStrictEqual([])
})

test('keeps the latest keyboard scroll when the browser reports an earlier request', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'key\na\nb\nc')
  instance.handleScroll(0, 40, 0)
  instance.handleKeyDown('cell:0:1', 'ArrowDown')
  expect(instance.renderScrollPosition()).toStrictEqual(['.ScrollContainer', 20])
  instance.handleKeyDown('cell:1:1', 'ArrowDown')
  expect(instance.renderScrollPosition()).toStrictEqual(['.ScrollContainer', 40])

  expect(instance.render()).toContainEqual(expect.objectContaining({ className: 'ScrollContainer', 'data-scrollRevision': '2' }))
  instance.handleScroll(20, 40, 0, '1')
  expect(instance.getComponentState().scrollTop).toBe(40)
  instance.handleScroll(40, 40, 0, '2')
  instance.handleScroll(20, 40, 0, '2')
  expect(instance.getComponentState().scrollTop).toBe(20)
})

test('renders a viewport-sized window and the final absolute row for a million rows', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => '')
  instance.setComponentState({
    ...instance.getComponentState(),
    cells: Array.from({ length: 1_000_000 }, () => ['value']),
    header: ['value'],
  })
  instance.handleScroll(19_999_400, 600, 0)
  const dom = await instance.render()
  expect(dom.filter((node) => node.className === 'TableRow')).toHaveLength(81)
  expect(dom).toContainEqual(expect.objectContaining({ name: 'cell:999999:0' }))
  expect(dom).toContainEqual(expect.objectContaining({ text: '1000000' }))
  expect(dom).toContainEqual(expect.objectContaining({ childCount: 80, className: 'TableBody', style: 'height: 20000000px; position: relative;' }))
})

test('binds native scrolling on the CSV scroll container', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'key\na\nb')
  expect(instance.render()).toContainEqual(expect.objectContaining({ className: 'ScrollContainer', onScroll: 'handleScroll' }))
})

test('updates the visible rows without requesting a scroll on native scroll events', async () => {
  const lines = ['key', ...Array.from({ length: 240 }, (_, index) => 'row ' + (index + 1))]
  const instance = await createInstanceWithReadFile(createContext(), async () => lines.join('\n'))
  expect(instance.render()).not.toContainEqual(expect.objectContaining({ name: 'cell:239:1' }))
  instance.handleScroll(4220, 600, 0)
  expect(instance.render()).toContainEqual(expect.objectContaining({ name: 'cell:239:1' }))
  expect(instance.renderScrollPosition()).toStrictEqual([])
})

test('clamps wheel scrolling to the content bounds', async () => {
  const instance = await createInstanceWithReadFile(createContext(), async () => 'key\na\nb')
  instance.handleWheel(10_000)
  expect(instance.getComponentState().scrollTop).toBe(0)
  instance.handleScroll(0, 20, 0)
  instance.handleWheel(10_000)
  expect(instance.getComponentState().scrollTop).toBe(20)
  instance.handleWheel(-10_000)
  expect(instance.getComponentState().scrollTop).toBe(0)
})

test('restores cursor state while rereading file content', async () => {
  const instance = await createInstanceWithReadFile(createContext({ columnIndex: 1, rowIndex: 1, value: 'draft' }), async () => 'key\na\nb')
  expect(instance.saveState()).toStrictEqual({
    columnIndex: 1,
    rowIndex: 1,
    uri: '/test.csv',
    value: 'draft',
  })
})

test('component state edits affect rendering and subsequent cell selection in one instance', async () => {
  const first = await createInstanceWithReadFile(undefined, async () => '')
  const second = await createInstanceWithReadFile(undefined, async () => '')
  first.setComponentState({ ...first.getComponentState(), cells: [['edited']], header: ['name'] })
  expect(JSON.stringify(first.render())).toContain('edited')
  first.handleDoubleClick('cell:0:1')
  expect(first.getComponentState().value).toBe('edited')
  expect(second.getComponentState().cells).not.toStrictEqual([['edited']])
})

test.each([
  ['10', '15'],
  ['', '42'],
  ['10', ''],
])('saves %j to %j and retains adjacent cells on reopen', async (before, after) => {
  let disk = `name,quantity,note\nApple,${before},red\nPear,20,green\n`
  const read = async () => disk
  const write = jest.fn(async (_uri: string, content: string) => {
    disk = content
  })
  const instance = await createInstanceWithReadFile(createContext(), read, write)
  instance.handleDoubleClick('cell:0:2')
  instance.handleEvent?.({ name: 'cellEditor', type: 'input', value: after })
  instance.handleKeyDown('cellEditor', 'Enter')
  expect(instance.isDirty()).toBe(true)
  expect(write).not.toHaveBeenCalled()
  await instance.save()
  expect(instance.isDirty()).toBe(false)
  expect(disk).toBe(`name,quantity,note\nApple,${after},red\nPear,20,green\n`)
  const reopened = await createInstanceWithReadFile(createContext(), read, write)
  expect(reopened.getComponentState().cells[0]).toStrictEqual(['Apple', after, 'red'])
})

test('saves added rows and columns and restores them after reopening', async () => {
  let disk = 'name,quantity,note\n'
  const read = async () => disk
  const write = jest.fn(async (_uri: string, content: string) => {
    disk = content
  })
  const instance = await createInstanceWithReadFile(createContext(), read, write)
  const edit = (row: number, column: number, value: string): void => {
    instance.handleDoubleClick(`cell:${row}:${column}`)
    instance.handleEvent?.({ name: 'cellEditor', type: 'input', value })
    instance.handleKeyDown('cellEditor', 'Enter')
  }
  edit(0, 1, 'Apple')
  edit(0, 2, '4')
  edit(0, 3, 'fresh')
  instance.handleEvent?.({ name: 'addRow', type: 'click' })
  edit(1, 1, 'Pear')
  instance.handleEvent?.({ name: 'addColumn', type: 'click' })
  edit(0, 4, 'fruit')

  expect(instance.isDirty()).toBe(true)
  await instance.save()
  expect(disk).toBe('name,quantity,note,Column 4\nApple,4,fresh,fruit\nPear,,,\n')
  const reopened = await createInstanceWithReadFile(createContext(), read, write)
  expect(reopened.getComponentState().header).toStrictEqual(['name', 'quantity', 'note', 'Column 4'])
  expect(reopened.getComponentState().cells).toStrictEqual([
    ['Apple', '4', 'fresh', 'fruit'],
    ['Pear', '', '', ''],
  ])
})

test('saves rows and columns inserted from the cell context menu and restores them after reopening', async () => {
  let disk = 'name,quantity\nApple,10\nPear,20\n'
  const read = async () => disk
  const write = async (_uri: string, content: string): Promise<void> => {
    disk = content
  }
  const instance = await createInstanceWithReadFile(createContext(), read, write)
  await instance.handleContextMenu({ name: 'cell:0:1', type: 'contextmenu', x: 40, y: 60 })
  instance.handleAddRowBelow()
  await instance.handleContextMenu({ name: 'cell:0:1', type: 'contextmenu', x: 40, y: 60 })
  instance.handleAddColumnRight()
  await instance.save()

  expect(disk).toBe('name,Column 3,quantity\nApple,,10\n,,\nPear,,20\n')
  const reopened = await createInstanceWithReadFile(createContext(), read, write)
  expect(reopened.getComponentState().header).toStrictEqual(['name', 'Column 3', 'quantity'])
  expect(reopened.getComponentState().cells).toStrictEqual([
    ['Apple', '', '10'],
    ['', '', ''],
    ['Pear', '', '20'],
  ])
})

test('Escape and unchanged commits leave the document clean', async () => {
  const write = jest.fn(async () => {})
  const instance = await createInstanceWithReadFile(createContext(), async () => 'key\na\n', write)
  instance.handleDoubleClick('cell:0:1')
  instance.handleEvent?.({ name: 'cellEditor', type: 'input', value: 'b' })
  instance.handleKeyDown('cellEditor', 'Escape')
  expect(instance.isDirty()).toBe(false)
  instance.handleDoubleClick('cell:0:1')
  instance.handleKeyDown('cellEditor', 'Enter')
  await instance.save()
  expect(instance.isDirty()).toBe(false)
  expect(write).not.toHaveBeenCalled()
})

test('failed saves retain committed edits and dirty state for retry', async () => {
  const write = jest.fn(async () => {
    throw new Error('disk full')
  })
  const instance = await createInstanceWithReadFile(createContext(), async () => 'key\na\n', write)
  instance.handleDoubleClick('cell:0:1')
  instance.handleEvent?.({ name: 'cellEditor', type: 'input', value: 'b' })
  instance.handleKeyDown('cellEditor', 'Enter')
  await expect(instance.save()).rejects.toThrow('disk full')
  expect(instance.isDirty()).toBe(true)
  expect(instance.getComponentState().cells[0]).toStrictEqual(['b'])
})

test('edits made during a pending save remain dirty', async () => {
  const { promise, resolve } = Promise.withResolvers<void>()
  const instance = await createInstanceWithReadFile(
    createContext(),
    async () => 'key\na\n',
    async () => promise,
  )
  const edit = (value: string): void => {
    instance.handleDoubleClick('cell:0:1')
    instance.handleEvent?.({ name: 'cellEditor', type: 'input', value })
    instance.handleKeyDown('cellEditor', 'Enter')
  }
  edit('b')
  const pending = instance.save()
  edit('c')
  resolve()
  await pending
  expect(instance.isDirty()).toBe(true)
})
