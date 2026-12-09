import type { Test } from '@lvce-editor/test-with-playwright'

export const name = 'csv-viewer.undo-committed-edit'

export const test: Test = async ({ expect, FileSystem, KeyBoard, Locator, Main }) => {
  const tmpDir = await FileSystem.getTmpDir()
  const uri = `${tmpDir}/undo-committed-edit.csv`
  const fixture = 'name,quantity,note\nApple,10,red\nPear,20,green\nPlum,30,purple\n'
  await FileSystem.writeFile(uri, fixture)
  await Main.openUri(uri)

  const editor = Locator('[name="cellEditor"]')
  const dirtyTabs = Locator('.MainTab.MainTabModified')
  const nameCell = Locator('[id="cell:0:1"]')
  const quantityCell = Locator('[id="cell:0:2"]')
  const noteCell = Locator('[id="cell:0:3"]')
  const secondName = Locator('[id="cell:1:1"]')
  await expect(nameCell).toHaveText('Apple')
  await expect(quantityCell).toHaveText('10')

  // eslint-disable-next-line @typescript-eslint/no-deprecated
  await nameCell.dispatchEvent('dblclick', { bubbles: true } as unknown as string)
  await expect(editor).toBeFocused()
  await expect(editor).toHaveValue('Apple')
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  await editor.type('Apricot')
  await KeyBoard.press('Enter')
  await expect(editor).toHaveCount(0)
  await expect(nameCell).toHaveText('Apricot')
  await expect(nameCell).toBeFocused()
  await expect(dirtyTabs).toBeVisible()

  await KeyBoard.press('Control+z')
  await expect(nameCell).toHaveText('Apple')
  await expect(nameCell).toBeFocused()
  await expect(quantityCell).toHaveText('10')
  await expect(noteCell).toHaveText('red')
  await expect(secondName).toHaveText('Pear')
  await expect(dirtyTabs).toHaveCount(0)

  // eslint-disable-next-line @typescript-eslint/no-deprecated
  await quantityCell.dispatchEvent('dblclick', { bubbles: true } as unknown as string)
  await expect(editor).toBeFocused()
  await expect(editor).toHaveValue('10')
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  await editor.type('17')
  await KeyBoard.press('Enter')
  await expect(editor).toHaveCount(0)
  await expect(quantityCell).toHaveText('17')
  await expect(quantityCell).toBeFocused()

  await KeyBoard.press('Control+z')
  await expect(quantityCell).toHaveText('10')
  await expect(quantityCell).toBeFocused()
  await expect(nameCell).toHaveText('Apple')
  await expect(noteCell).toHaveText('red')
  await expect(dirtyTabs).toHaveCount(0)

  await KeyBoard.press('Control+Shift+Z')
  await expect(quantityCell).toHaveText('17')
  await KeyBoard.press('Control+z')
  await expect(quantityCell).toHaveText('10')

  // eslint-disable-next-line @typescript-eslint/no-deprecated
  await secondName.dispatchEvent('dblclick', { bubbles: true } as unknown as string)
  await expect(editor).toBeFocused()
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  await editor.type('discarded')
  await KeyBoard.press('Escape')
  await expect(editor).toHaveCount(0)
  await expect(secondName).toHaveText('Pear')
  await KeyBoard.press('Control+z')
  await expect(secondName).toHaveText('Pear')
  await expect(nameCell).toHaveText('Apple')
  await expect(quantityCell).toHaveText('10')
  await expect(dirtyTabs).toHaveCount(0)

  if ((await FileSystem.readFile(uri)) !== fixture) {
    throw new Error('Undo must not change the CSV file')
  }
}
