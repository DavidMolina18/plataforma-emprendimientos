import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFormControl } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createBusinessSchema } from '@plataforma/shared';

const categorySchema = createBusinessSchema.pick({ categoryId: true });
const validCategoryId = '123e4567-e89b-42d3-a456-426614174000';

test('the shared create schema reports the selection error first for an empty category', () => {
  const result = createBusinessSchema.safeParse({
    name: 'Example business',
    story: 'A sufficiently detailed story.',
    whatsapp: '+573001234567',
    categoryId: '',
  });
  assert.equal(result.success, false);
  if (result.success) return;
  assert.deepEqual(result.error.issues[0].path, ['categoryId']);
  assert.equal(result.error.issues[0].message, 'Debes seleccionar una categoría');
});

for (const categoryId of ['', 'not-a-uuid', validCategoryId]) {
  test(`the category resolver gates valid submission for ${categoryId || 'the empty default'}`, async () => {
    const form = createFormControl({
      defaultValues: { categoryId: '' },
      resolver: zodResolver(categorySchema),
    });
    form.register('categoryId');
    assert.equal(form.getValues('categoryId'), '');
    if (categoryId) form.setValue('categoryId', categoryId);

    let validSubmitCalls = 0;
    let invalidSubmitCalls = 0;
    await form.handleSubmit(
      (values) => {
        validSubmitCalls++;
        assert.equal(values.categoryId, validCategoryId);
      },
      (errors) => {
        invalidSubmitCalls++;
        assert.ok(errors.categoryId);
        if (!categoryId) {
          assert.equal(errors.categoryId.message, 'Debes seleccionar una categoría');
        }
      },
    )();

    assert.equal(validSubmitCalls, categoryId === validCategoryId ? 1 : 0);
    assert.equal(invalidSubmitCalls, categoryId === validCategoryId ? 0 : 1);
  });
}
