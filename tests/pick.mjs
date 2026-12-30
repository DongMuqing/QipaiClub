// Use the same controls as a player. The options are rendered in the document
// top layer, including when the trigger itself is in a different dialog.
export async function pick(trigger,value){
  const page=trigger.page()
  await trigger.click()
  const list=page.locator('dialog.choice-sheet[open]')
  const options=list.getByRole('option')
  await options.first().waitFor()
  const values=await options.evaluateAll(nodes=>nodes.map(n=>n.value))
  const index=values.indexOf(String(value))
  if(index<0)throw new Error('未找到选择项 '+value)
  await options.nth(index).click();await list.waitFor({state:'hidden'})
  return values.length
}
