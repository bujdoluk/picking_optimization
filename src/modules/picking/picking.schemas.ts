import { z } from 'zod';
import { CONSTANTS } from '../../shared/constants.js';
import { API_MESSAGES } from '../../shared/messages.js';

const CoordinateSchema = z.number().min(-CONSTANTS.MAX_COORDINATE).max(CONSTANTS.MAX_COORDINATE);

const PointSchema = z
  .strictObject({
    x: CoordinateSchema,
    y: CoordinateSchema,
    z: CoordinateSchema.meta({ description: 'Vertical axis — floor level (e.g. 0, 100, 200)' }),
  })
  .meta({ id: 'Point3D' });

const ProductIdSchema = z.string().trim().min(1).max(CONSTANTS.MAX_PRODUCT_ID_LENGTH);

function findDuplicates(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) duplicates.add(id);
    seen.add(id);
  }
  return [...duplicates];
}

export const OptimizePickingRequestSchema = z
  .strictObject({
    products: z
      .array(ProductIdSchema)
      .min(1)
      .max(CONSTANTS.MAX_PRODUCTS_PER_ORDER)
      .superRefine((products, ctx) => {
        const duplicates = findDuplicates(products);
        if (duplicates.length > 0) {
          ctx.addIssue({
            code: 'custom',
            message: API_MESSAGES.duplicateProductIds(duplicates),
          });
        }
      })
      .meta({ description: 'Product IDs to pick, each at most once', example: ['product-1', 'product-2'] }),
    startingPosition: PointSchema.meta({ description: 'Where the worker starts' }),
  })
  .meta({ id: 'OptimizePickingRequest' });

export type OptimizePickingRequest = z.infer<typeof OptimizePickingRequestSchema>;

export const OptimizePickingResponseSchema = z
  .object({
    distance: z.number().meta({ description: 'Total path length from the starting position to the last pick, rounded to 2 decimals' }),
    pickingOrder: z
      .array(z.object({ productId: z.string(), positionId: z.string() }))
      .meta({ description: 'Positions in the order they should be visited' }),
  })
  .meta({
    id: 'OptimizePickingResponse',
    example: {
      distance: 113.42,
      pickingOrder: [
        { productId: 'product-2', positionId: 'position-241' },
        { productId: 'product-1', positionId: 'position-31' },
      ],
    },
  });

export type OptimizePickingResponse = z.infer<typeof OptimizePickingResponseSchema>;
