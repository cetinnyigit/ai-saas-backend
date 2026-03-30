# AI SaaS Backend — Proje Bağlamı

Bu dosya, projenin tüm mimari kararlarını ve planını içerir.
Claude Code veya herhangi bir AI asistana bağlam vermek için kullanılır.

---

## Proje Amacı

HubX benzeri global mobil uygulamalar için ölçeklenebilir, monetization odaklı AI backend servisi.

Temel özellikler:
- JWT tabanlı kullanıcı kimlik doğrulama (local + Google + Apple OAuth)
- Free / Premium abonelik sistemi (RevenueCat ile)
- Plan bazlı kullanım limitleri (rate limiting)
- AI destekli metin üretimi (OpenAI)
- AI destekli görsel üretimi (DALL·E / Stability AI) — async queue ile
- Kullanıcı davranış analitiği (login, AI kullanım, upgrade eventleri)

Mimari hedef: Başlangıçta monolitik, ileride microservice ve event-driven yapıya geçişe hazır modüler tasarım.

---

## Teknoloji Yığını

| Katman | Teknoloji | Neden |
|--------|-----------|-------|
| Runtime | Node.js 20 LTS | — |
| Çerçeve | NestJS + TypeScript | Modüler yapı, microservice geçişi kolay |
| Ana veritabanı | PostgreSQL 16 | — |
| ORM | Prisma | TypeORM'den daha temiz migration ve tip güvenliği |
| Cache / Queue | Redis + BullMQ | Rate limit, AI önbellekleme, görsel üretimi queue |
| Auth | Passport.js + JWT | NestJS ile native entegrasyon |
| Abonelik | RevenueCat | Mobil (App Store + Play Store) için en uygun |
| Loglama | Pino | Winston'dan hızlı, JSON formatı |
| Hata takibi | Sentry | — |
| Dağıtım | Railway / Fly.io (v1) | Hızlı başlangıç, sonra AWS/GCP |

---

## Veritabanı Şeması

### Tablolar

**users**
- `id` cuid PK
- `email` unique
- `passwordHash` nullable (sosyal giriş kullanıcılarında null)
- `displayName`, `avatarUrl`
- `provider` enum: LOCAL | GOOGLE | APPLE
- `providerId` (OAuth sağlayıcı ID'si)
- `isVerified`, `isActive`, `lastLoginAt`

**refresh_tokens**
- `token` unique
- `userId` → users
- `expiresAt`, `revokedAt`
- `userAgent`, `ipAddress` (cihaz bazlı yönetim)

**email_verifications** ve **password_resets**
- `token` unique, `expiresAt`, `usedAt`

**subscriptions**
- `userId` unique → users (bire-bir ilişki)
- `plan` enum: FREE | PREMIUM
- `status` enum: ACTIVE | CANCELLED | EXPIRED | TRIAL | PAST_DUE
- `externalId` (RevenueCat subscription ID)
- `store`: "app_store" | "play_store" | "stripe"
- `currentPeriodStart`, `currentPeriodEnd`, `trialEndsAt`

**plan_limits**
- `plan` unique (FREE / PREMIUM)
- `dailyTextRequests`, `dailyImageRequests`
- `maxTokensPerRequest`, `imageResolution`
- Veritabanında tutulur — hard-code değil, admin tarafından güncellenebilir

**usage_logs**
- `userId` → users
- `feature` enum: TEXT_GENERATION | IMAGE_GENERATION
- `tokensUsed`, `promptLength`, `responseLength`
- `modelUsed` (gpt-4o, dall-e-3 vb.)
- `latencyMs`
- `costUsd` Decimal(10,6) — gerçek maliyet takibi
- `success`, `errorCode`

**analytics_events**
- `userId` nullable → users
- `eventType` enum: USER_REGISTERED | USER_LOGIN | AI_REQUEST | AI_REQUEST_FAILED | LIMIT_HIT | PLAN_UPGRADED | PLAN_DOWNGRADED | SUBSCRIPTION_CANCELLED | SUBSCRIPTION_RENEWED
- `properties` Json — esnek, schema değiştirmeden yeni event verisi eklenebilir
- `platform`: "ios" | "android" | "web"
- `appVersion`, `ipAddress`, `userAgent`

---

## Klasör Yapısı

```
src/
├── modules/
│   ├── auth/
│   │   ├── auth.module.ts
│   │   ├── auth.controller.ts
│   │   ├── auth.service.ts
│   │   ├── strategies/
│   │   │   ├── jwt.strategy.ts
│   │   │   ├── google.strategy.ts
│   │   │   └── apple.strategy.ts
│   │   ├── guards/
│   │   │   ├── jwt-auth.guard.ts
│   │   │   └── refresh-token.guard.ts
│   │   └── dto/
│   │       ├── register.dto.ts
│   │       ├── login.dto.ts
│   │       └── refresh-token.dto.ts
│   ├── users/
│   │   ├── users.module.ts
│   │   ├── users.controller.ts
│   │   ├── users.service.ts
│   │   └── dto/
│   ├── ai/
│   │   ├── ai.module.ts
│   │   ├── ai.controller.ts
│   │   ├── ai.service.ts
│   │   ├── providers/
│   │   │   ├── ai-provider.interface.ts
│   │   │   └── openai.provider.ts
│   │   ├── queues/
│   │   │   └── image-generation.queue.ts
│   │   └── dto/
│   ├── billing/
│   │   ├── billing.module.ts
│   │   ├── billing.controller.ts
│   │   ├── billing.service.ts
│   │   └── dto/
│   └── analytics/
│       ├── analytics.module.ts
│       ├── analytics.service.ts
│       └── dto/
├── common/
│   ├── decorators/
│   │   ├── current-user.decorator.ts
│   │   └── plan.decorator.ts
│   ├── filters/
│   │   └── http-exception.filter.ts
│   ├── guards/
│   │   └── plan-limit.guard.ts
│   ├── interceptors/
│   │   ├── logging.interceptor.ts
│   │   └── usage-tracking.interceptor.ts
│   └── pipes/
│       └── validation.pipe.ts
├── config/
│   ├── app.config.ts
│   ├── database.config.ts
│   ├── redis.config.ts
│   ├── jwt.config.ts
│   └── ai.config.ts
└── prisma/
    ├── prisma.module.ts
    └── prisma.service.ts

prisma/
├── schema.prisma
└── seed.ts
```

---

## Modül Geliştirme Sırası

1. **PrismaModule + PrismaService** — diğer her şeyin temeli
2. **Auth modülü** — register, login, refresh token, logout, Google/Apple OAuth
3. **Users modülü** — profil görüntüleme ve güncelleme
4. **Billing modülü** — RevenueCat webhook, plan güncelleme
5. **AI modülü** — metin üretimi (streaming), görsel üretimi (BullMQ queue)
6. **Analytics modülü** — event tracking, interceptor ile otomatik loglama

---

## Ortam Değişkenleri

```env
# Uygulama
NODE_ENV=development
PORT=3000
APP_URL=http://localhost:3000

# Veritabanı
DATABASE_URL=postgresql://user:password@localhost:5432/ai_saas_db

# Redis
REDIS_URL=redis://localhost:6379

# JWT
JWT_ACCESS_SECRET=your-access-secret-min-32-chars
JWT_REFRESH_SECRET=your-refresh-secret-min-32-chars
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=30d

# OAuth
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
APPLE_CLIENT_ID=
APPLE_TEAM_ID=
APPLE_KEY_ID=
APPLE_PRIVATE_KEY=

# OpenAI
OPENAI_API_KEY=

# RevenueCat
REVENUECAT_API_KEY=
REVENUECAT_WEBHOOK_SECRET=

# Sentry
SENTRY_DSN=
```

---

## Docker Compose (Yerel Geliştirme)

```yaml
version: '3.9'
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: user
      POSTGRES_PASSWORD: password
      POSTGRES_DB: ai_saas_db
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    command: redis-server --save 60 1

volumes:
  postgres_data:
```

---

## Önemli Mimari Kararlar

- **RevenueCat tercih edildi** — Stripe yerine. Mobil in-app purchase için App Store ve Play Store ile doğrudan entegre.
- **Apple Sign-In zorunlu** — iOS App Store politikası gereği, sosyal giriş varsa Apple da olmak zorunda.
- **AI sağlayıcısı soyutlandı** — `AiProviderInterface` üzerinden çalışır, OpenAI'den başka sağlayıcıya geçiş kolaylaşır.
- **Görsel üretimi async** — BullMQ queue ile yapılır, senkron HTTP isteğinde timeout riski var.
- **Redis 3 ayrı DB** — db:0 rate limiting, db:1 AI cache, db:2 BullMQ queue.
- **PlanLimit veritabanında** — Hard-code değil, admin tarafından güncellenebilir.
- **Modüler sınırlar** — Her modül bağımsız, ileride microservice olarak çıkartılabilir.

---

## Git Workflow

Her önemli adım tamamlandığında aşağıdaki komutu çalıştır:

```bash
git add .
git commit -m "<tip>(<modül>): <açıklama>"
git push origin main
```

### Commit tipleri
- `feat` — yeni özellik
- `fix` — hata düzeltme
- `chore` — yapılandırma, bağımlılık
- `refactor` — kod düzenleme

### Commit atılacak adımlar
| Adım tamamlandığında | Commit mesajı örneği |
|----------------------|----------------------|
| Proje kurulumu | `chore: initial nestjs project setup` |
| Prisma şeması | `chore(prisma): add schema and seed` |
| PrismaModule | `feat(prisma): add prisma module and service` |
| Auth modülü | `feat(auth): add register, login, refresh, logout` |
| JWT strategy | `feat(auth): add jwt and refresh token strategies` |
| Google/Apple OAuth | `feat(auth): add google and apple oauth` |
| Users modülü | `feat(users): add user profile endpoints` |
| Billing modülü | `feat(billing): add revenuecat webhook and plan logic` |
| AI metin üretimi | `feat(ai): add text generation endpoint` |
| AI görsel üretimi | `feat(ai): add image generation with bullmq queue` |
| Analytics modülü | `feat(analytics): add event tracking service` |
| Rate limiting | `feat(common): add plan-based rate limiting guard` |

### Kural
Her modül veya önemli özellik bittikten sonra beklemeden commit at ve push yap.
Yarım kalan işleri commit etme — önce tamamla, sonra push.

---

## Başlarken

```bash
# Bağımlılıkları yükle
npm install

# Prisma client oluştur
npx prisma generate

# Migration çalıştır
npx prisma migrate dev --name init

# Seed (plan limitleri)
npx prisma db seed

# Geliştirme sunucusu
npm run start:dev
```
