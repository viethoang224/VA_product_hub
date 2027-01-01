import { NextResponse } from 'next/server';
import path from 'node:path';
import fs from 'node:fs/promises';
import { getGeminiClient } from '@/lib/gemini';

export const runtime = 'nodejs';

interface CatalogCandidate {
  id: string;
  name: string;
  category: string;
  material: string;
  dimensions: string;
  actualColor?: string;
  image?: string;
}

interface VisualSearchRequest {
  imageDataUrl?: string;
  catalog?: CatalogCandidate[];
}

interface ContentBlock {
  type: 'text' | 'image';
  text?: string;
  mime_type?: string;
  data?: string;
}

const MAX_CATALOG_IMAGES = 12;
const localImageCache = new Map<string, { mimeType: string; base64: string }>();

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mimeType = match[1].toLowerCase();
  if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mimeType)) {
    return null;
  }
  return {
    mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
    base64: match[2].replace(/\s+/g, ''),
  };
}

async function resolveCatalogImage(
  imageSrc?: string
): Promise<{ mimeType: string; base64: string } | null> {
  if (!imageSrc) return null;

  if (imageSrc.startsWith('data:image/')) {
    return parseDataUrl(imageSrc);
  }

  // Only allow safe local assets inside public/images/
  if (imageSrc.startsWith('/images/')) {
    const cached = localImageCache.get(imageSrc);
    if (cached) return cached;

    const publicImagesRoot = path.resolve(process.cwd(), 'public', 'images');
    const candidatePath = path.resolve(process.cwd(), 'public', imageSrc.replace(/^\/+/, ''));
    if (!candidatePath.startsWith(publicImagesRoot + path.sep)) {
      return null;
    }
    try {
      const buf = await fs.readFile(candidatePath);
      const ext = path.extname(candidatePath).toLowerCase();
      const mimeType =
        ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const resolved = { mimeType, base64: buf.toString('base64') };
      localImageCache.set(imageSrc, resolved);
      return resolved;
    } catch {
      return null;
    }
  }

  return null;
}

const VISUAL_SEARCH_SCHEMA = {
  type: 'object',
  properties: {
    detectedTitle: {
      type: 'string',
      description: 'Tên gọi ngắn gọn tiếng Việt của sản phẩm nội thất/decor trong ảnh khách hàng gửi.',
    },
    detectedCategory: {
      type: 'string',
      description:
        'Chọn 1 trong 4 danh mục phù hợp nhất: Đèn Decor, Gốm sứ nghệ thuật, Nội thất gỗ, Mây tre đan.',
    },
    detectedMaterial: {
      type: 'string',
      description: 'Chất liệu chính quan sát được (tiếng Việt, ngắn gọn).',
    },
    detectedDimensions: {
      type: 'string',
      description: 'Ước lượng kích thước tổng thể ngắn gọn (VD: Ø40 × 35 cm).',
    },
    detectedColor: {
      type: 'string',
      description: 'Tông màu/bề mặt hoàn thiện chủ đạo (tiếng Việt).',
    },
    detectedStyle: {
      type: 'string',
      description: 'Phong cách thiết kế (VD: Indochine, Wabi-sabi, Bắc Âu, Thủ công tự nhiên).',
    },
    exactMatchFound: {
      type: 'boolean',
      description:
        'True nếu sản phẩm khớp nhất có cùng thiết kế/kiểu dáng & chất liệu với ảnh khách hàng (độ giống >= 80%).',
    },
    summary: {
      type: 'string',
      description:
        '1 câu tiếng Việt ngắn gọn tóm tắt nhận diện cho nhân viên showroom (có sẵn mẫu hay nên tư vấn mẫu tương tự/đặt xưởng).',
    },
    matches: {
      type: 'array',
      description: 'Tối đa 3 sản phẩm từ danh mục được xếp hạng theo độ tương đồng trực quan giảm dần.',
      items: {
        type: 'object',
        properties: {
          productId: {
            type: 'string',
            description: 'ID chính xác của sản phẩm trong danh mục cung cấp.',
          },
          similarity: {
            type: 'integer',
            description: 'Điểm tương đồng trực quan từ 0 đến 100.',
          },
          matchType: {
            type: 'string',
            description: 'Một trong: exact (>=80), similar (50-79), alternative (<50).',
          },
          reason: {
            type: 'string',
            description:
              '1 câu tiếng Việt ngắn gọn giải thích điểm giống hoặc khác nhau để sales tư vấn khách.',
          },
        },
        required: ['productId', 'similarity', 'matchType', 'reason'],
      },
    },
  },
  required: [
    'detectedTitle',
    'detectedCategory',
    'detectedMaterial',
    'detectedDimensions',
    'detectedColor',
    'detectedStyle',
    'exactMatchFound',
    'summary',
    'matches',
  ],
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as VisualSearchRequest;

    if (!body.imageDataUrl || typeof body.imageDataUrl !== 'string') {
      return NextResponse.json(
        { error: 'Thiếu dữ liệu hình ảnh để tìm kiếm.' },
        { status: 400 }
      );
    }

    const parsedQueryImage = parseDataUrl(body.imageDataUrl);
    if (!parsedQueryImage) {
      return NextResponse.json(
        { error: 'Định dạng ảnh không hợp lệ. Vui lòng dùng JPG, PNG hoặc WebP.' },
        { status: 400 }
      );
    }

    const catalog = Array.isArray(body.catalog) ? body.catalog.slice(0, 40) : [];
    const validIds = new Set(catalog.map((c) => c.id));

    const inputBlocks: ContentBlock[] = [
      {
        type: 'text',
        text: 'ẢNH KHÁCH HÀNG CẦN TÌM (QUERY IMAGE): Hãy phân tích sản phẩm chính trong ảnh này (hình dáng, chất liệu, màu sắc, loại sản phẩm).',
      },
      {
        type: 'image',
        mime_type: parsedQueryImage.mimeType,
        data: parsedQueryImage.base64,
      },
    ];

    if (catalog.length > 0) {
      inputBlocks.push({
        type: 'text',
        text: `DANH MỤC SẢN PHẨM HIỆN CÓ TRONG SHOWROOM (${catalog.length} mẫu). Hãy so sánh trực quan ảnh khách hàng với từng mẫu bên dưới và trả về tối đa 3 mẫu khớp nhất (chỉ dùng productId có trong danh sách):`,
      });

      const resolvedImages = await Promise.all(
        catalog.slice(0, MAX_CATALOG_IMAGES).map((item) => resolveCatalogImage(item.image))
      );

      catalog.forEach((item, idx) => {
        const line = `[productId=${item.id}] Tên: ${item.name} | Danh mục: ${item.category} | Chất liệu: ${item.material} | Kích thước: ${item.dimensions}${item.actualColor ? ` | Màu sắc: ${item.actualColor}` : ''}`;
        inputBlocks.push({ type: 'text', text: line });
        const img = idx < MAX_CATALOG_IMAGES ? resolvedImages[idx] : null;
        if (img) {
          inputBlocks.push({
            type: 'image',
            mime_type: img.mimeType,
            data: img.base64,
          });
        }
      });
    } else {
      inputBlocks.push({
        type: 'text',
        text: 'Danh mục hiện chưa có sản phẩm nào. Hãy phân tích sản phẩm trong ảnh và trả về matches là mảng rỗng [].',
      });
    }

    const ai = getGeminiClient();

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Bạn là chuyên gia nhận diện sản phẩm nội thất & decor tại showroom bán hàng. ' +
        'Nhiệm vụ: so sánh trực quan ảnh sản phẩm khách hàng cung cấp với danh mục sản phẩm có sẵn trong kho. ' +
        'Đánh giá công bằng và khách quan: nếu cùng kiểu dáng/chất liệu/sản phẩm cho điểm 82-99 (exact); nếu cùng nhóm/chất liệu nhưng khác kiểu dáng cho điểm 45-78 (similar); nếu chỉ là gợi ý thay thế cho điểm 15-44 (alternative). ' +
        'Nếu ảnh khách gửi là một sản phẩm hoàn toàn không giống mẫu nào trong kho, đặt exactMatchFound = false và chỉ gợi ý các mẫu gần nhất nếu có điểm >= 25. ' +
        'Luôn trả lời bằng tiếng Việt ngắn gọn, rõ ràng, chuyên nghiệp cho nhân viên bán hàng.',
      input: inputBlocks as Parameters<typeof ai.interactions.create>[0]['input'],
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: VISUAL_SEARCH_SCHEMA,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'Hệ thống nhận diện không trả về kết quả. Vui lòng thử lại với ảnh rõ nét hơn.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as {
      detectedTitle: string;
      detectedCategory: string;
      detectedMaterial: string;
      detectedDimensions: string;
      detectedColor: string;
      detectedStyle: string;
      exactMatchFound: boolean;
      summary: string;
      matches: {
        productId: string;
        similarity: number;
        matchType: 'exact' | 'similar' | 'alternative';
        reason: string;
      }[];
    };

    const sanitizedMatches = (Array.isArray(parsed.matches) ? parsed.matches : [])
      .filter((m) => validIds.has(m.productId))
      .map((m) => {
        const score = Math.max(0, Math.min(100, Math.round(Number(m.similarity) || 0)));
        const normalizedType: 'exact' | 'similar' | 'alternative' =
          score >= 80 ? 'exact' : score >= 50 ? 'similar' : 'alternative';
        return {
          productId: m.productId,
          similarity: score,
          matchType: normalizedType,
          reason: m.reason || '',
        };
      })
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, 3);

    return NextResponse.json({
      detectedTitle: parsed.detectedTitle || 'Mẫu sản phẩm mới',
      detectedCategory: parsed.detectedCategory || 'Đèn Decor',
      detectedMaterial: parsed.detectedMaterial || 'Đang xác minh',
      detectedDimensions: parsed.detectedDimensions || 'Đang đo mẫu',
      detectedColor: parsed.detectedColor || 'Tự nhiên',
      detectedStyle: parsed.detectedStyle || 'Decor hiện đại',
      exactMatchFound:
        Boolean(parsed.exactMatchFound) &&
        sanitizedMatches.length > 0 &&
        sanitizedMatches[0].similarity >= 78,
      summary: parsed.summary || '',
      matches: sanitizedMatches,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);

    if (message === 'GEMINI_API_KEY_MISSING' || message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      return NextResponse.json(
        {
          error:
            'Chưa cấu hình hoặc khóa API Gemini không hợp lệ. Vui lòng kiểm tra khóa API trong Settings > Secrets.',
        },
        { status: 403 }
      );
    }

    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      return NextResponse.json(
        {
          error:
            'Hệ thống nhận diện AI tạm thời quá tải hạn mức. Vui lòng thử lại sau vài giây.',
        },
        { status: 429 }
      );
    }

    console.error('[visual-search] error:', err);
    return NextResponse.json(
      { error: 'Không thể phân tích hình ảnh lúc này. Vui lòng thử lại.' },
      { status: 500 }
    );
  }
}
