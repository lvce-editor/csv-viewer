import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'csv-viewer.component-state'

interface ComponentInfo {
  readonly editable: boolean
  readonly moduleId: string
  readonly uid: number
}

interface CsvComponentState {
  readonly cells: readonly (readonly string[])[]
}

export const test: Test = async ({ ComponentState, expect, FileSystem, Locator, Main }) => {
  const tmpDir = await FileSystem.getTmpDir()
  await FileSystem.writeFile(`${tmpDir}/state.csv`, 'name,value\noriginal,1\n')
  await Main.openUri(`${tmpDir}/state.csv`)
  const table = Locator('.Table')
  await expect(table).toBeVisible()
  const components = (await ComponentState.getComponents()) as readonly ComponentInfo[]
  const component = components.find((item) => item.moduleId === 'ExtensionView')
  if (!component?.editable) {
    throw new Error('Expected editable extension component state')
  }
  const state = await ComponentState.getState<CsvComponentState>(component.uid)
  const { cells } = state
  if (cells[0][0] !== 'original') {
    throw new Error('Expected live CSV cells')
  }
  await ComponentState.setState(component.uid, { ...state, cells: [['edited', '2']] })
  const firstRow = Locator('.TableBody .TableRow').nth(0)
  const firstCell = firstRow.locator('.TableCell').nth(1)
  await expect(firstCell).toHaveText('edited')
}
