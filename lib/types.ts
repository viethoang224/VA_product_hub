export type ProductStatus =
  | 'ready'
  | 'missing_actual'
  | 'missing_info';

export type Model3DTier = 'concept' | 'visual' | 'production';

export type VerificationStatus = 'approved' | 'pending' | 'revision';

export interface CostItem {
  id: string;
  label: string;
  description: string;
  amount: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  subCategory?: string;
  material: string;
  dimensions: string;
  weightKg: number;
  moq: string;
  wholesalePrice: number;
  retailPrice: number;
  status: ProductStatus;
  completeness: number;
  subtitle: string;
  image: string;
  actualImage?: string;
  actualImages?: string[];
  actualVideos?: {
    id: string;
    filename: string;
    poster: string;
    videoUrl?: string;
    durationLabel?: string;
    syncedAt: string;
  }[];
  has3D: boolean;
  model3DFile?: string;
  model3DTier: Model3DTier;
  model3DPolygons?: number;
  model3DType: 'lamp_rattan' | 'vase_ceramic' | 'chair_wood' | 'lamp_brass' | 'tray_bamboo';
  variantCount: number;
  supplier: string;
  actualDimensions: string;
  actualColor: string;
  verificationStatus: VerificationStatus;
  verificationNote?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  costItems: CostItem[];
  updatedAt: string;
  effectiveDate: string;
}

export interface CaptureItem {
  id: string;
  title: string;
  source: 'Pinterest' | 'Camera thực tế' | 'Website URL' | 'Upload';
  capturedBy: string;
  capturedAt: string;
  note: string;
  image: string;
  suggestedCategory: string;
  suggestedMaterial: string;
  suggestedDimensions: string;
}

export interface CategoryRequiredAttr {
  code: string;
  name: string;
  dataType: 'Select' | 'Multi-select' | 'Text / Spec' | 'Number';
  required: boolean;
}

export interface CategoryNode {
  id: string;
  code: string;
  name: string;
  icon: 'lightbulb' | 'ceramic' | 'chair' | 'leaf';
  skuCount: number;
  readyRate: number;
  children: { id: string; name: string; skuCount: number }[];
  requiredAttrs: CategoryRequiredAttr[];
}

export interface VariantItem {
  id: string;
  sku: string;
  productId: string;
  productName: string;
  image: string;
  axis: 'Màu sắc / Bề mặt' | 'Kích thước' | 'Chất liệu đệm / chao' | 'Size / Kích thước / Chất liệu';
  size?: string;
  dimensions?: string;
  material?: string;
  attributes: string[];
  price: number;
  status: ProductStatus;
}

export type CollectionStatus = 'active' | 'upcoming' | 'project';

export interface CollectionItem {
  id: string;
  name: string;
  description: string;
  status: CollectionStatus;
  productCount: number;
  readyPercent: number;
  images: [string, string];
}

export interface AttributeItem {
  id: string;
  code: string;
  name: string;
  dataType: 'Multi-select' | 'Text / Spec' | 'Number' | 'Select';
  sampleValue: string;
  required: boolean;
  appliedCount: number;
}

export type MediaCategory = 'reference' | 'concept_3d' | 'actual' | 'commercial';

export type MediaType = 'image' | 'video';

export type MediaSource = 'camera' | 'screenshot' | 'upload' | 'url';

export type MediaApprovalStatus = 'pending' | 'approved' | 'rejected';

export type MediaFolder = string;

export interface MediaFolderConfig {
  id: string;
  path: MediaFolder;
  name: string;
  description: string;
  autoRule?: string;
  isSystem?: boolean;
}

export interface MediaAsset {
  id: string;
  filename: string;
  formatLabel: string;
  formatTone: 'navy' | 'penn' | 'indigo';
  sizeLabel: string;
  mediaType?: MediaType;
  videoUrl?: string;
  durationLabel?: string;
  source?: MediaSource;
  approvalStatus?: MediaApprovalStatus;
  reviewNote?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  uploadedBy?: string;
  uploadedByRole?: string;
  syncedToProduct?: boolean;
  syncedAt?: string;
  syncedProductId?: string;
  category: MediaCategory;
  categoryLabel: string;
  folder: MediaFolder;
  image: string;
  linkedSku?: string;
  linkedProductName?: string;
  uploadedAt: string;
  tags: string[];
}

export interface BOQItem {
  id: string;
  name: string;
  sku: string;
  image: string;
  needed: number;
  available: number;
  unitPrice: number;
  isCustom?: boolean;
  note?: string;
}

export interface ProjectBOQ {
  id: string;
  name: string;
  client: string;
  dueDate: string;
  status: 'in_progress' | 'ready' | 'missing';
  statusLabel: string;
  quoteNumber: string;
  quoteVersion: string;
  validDays: number;
  installationFee: number;
  discountPercent: number;
  vatPercent: number;
  totalBudgetLabel?: number;
  items: BOQItem[];
  totalItemsTarget: number;
}

export interface SyncJob {
  id: string;
  filename: string;
  type: string;
  recordCountLabel: string;
  actor: string;
  timestamp: string;
  status: 'success' | 'warning';
  statusLabel: string;
  format: 'XLSX' | 'CSV' | 'JSON';
}

export type UserRole = 'Admin' | 'Product Manager' | '3D Designer' | 'Sales & BOQ';
export type UserStatus = 'active' | 'pending' | 'locked';

export interface TeamUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  lastActive: string;
  status: UserStatus;
  avatar?: string;
  initials: string;
  avatarTone: 'navy' | 'penn' | 'primary' | 'muted';
}

export interface SystemSettings {
  orgName: string;
  currency: 'VND' | 'USD';
  language: 'vi-VN' | 'en-US';
  skuPrefix: string;
  requireActualPhoto: boolean;
  requireCostAndSpecs: boolean;
  require3DForLightingAndFurniture: boolean;
  cdnUrl: string;
  webhookUrl: string;
  autoBackupDaily: boolean;
}

export interface ActivityLog {
  id: string;
  actor: string;
  role?: string;
  action: string;
  target: string;
  detail?: string;
  href?: string;
  thumbnail?: string;
  reviewStatus?: MediaApprovalStatus;
  productId?: string;
  mediaId?: string;
  diff?: {
    field: string;
    before: string;
    after: string;
  };
  timestamp: string;
  category: 'product' | 'media' | 'boq' | 'data' | 'system';
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  read: boolean;
  href: string;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}
