# Iteration 1: Security Quick Wins (~3h)

**Цель:** Устранить критические security уязвимости быстрыми изменениями.

---

## Задачи

### 1.1 crypto.randomBytes (~1h)

**Файлы:**
- `src/stratum/connection.ts:301`
- `src/wallet/application/utxo-selector.ts:97`

**Проблема:** `Math.random()` используется для криптографических операций (extranonce1, UTXO shuffle). Это предсказуемо и небезопасно.

**Изменения:**

```typescript
// src/stratum/connection.ts
import { randomBytes } from 'crypto';

private generateExtranonce1(): string {
  return randomBytes(4).toString('hex');
}
```

```typescript
// src/wallet/application/utxo-selector.ts
import { randomInt } from 'crypto';

function shuffleRandom(utxos: Utxo[]): Utxo[] {
  const result = [...utxos];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
```

**Тест:** Unit test для randomness distribution.

---

### 1.2 API Rate Limiting (~1h)

**Файл:** `src/api/index.ts`

**Проблема:** REST API без защиты от DDoS/brute-force атак.

**Зависимости:**
```bash
npm install express-rate-limit
```

**Изменения:**
```typescript
import rateLimit from 'express-rate-limit';

// После express() initialization
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later' },
});

// Apply to API routes
app.use('/api/', apiLimiter);

// Stricter limit for sensitive endpoints
const strictLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
});
app.use('/api/v2/miners/:minerId/payouts', strictLimiter);
```

---

### 1.3 .env cleanup (~30m)

**Проблема:** `.env` файлы с credentials могут быть в git истории.

**Команды:**
```bash
# 1. Проверить что .env в .gitignore
grep -q "^\.env" .gitignore || echo ".env" >> .gitignore
grep -q "^\.env\.local" .gitignore || echo ".env.local" >> .gitignore

# 2. Удалить из git (если есть)
git rm --cached .env .env.local 2>/dev/null || true

# 3. Перегенерировать credentials на production
# (manual step - new DATABASE_URL, etc.)
```

---

### 1.4 Docker port unification (~30m)

**Проблема:** HEALTHCHECK на 9300, config default 9100 - несоответствие.

**Файлы:**
- `Dockerfile`
- `docker-compose.yml`
- `src/config/schema.ts`

**Изменения в Dockerfile:**
```dockerfile
# Заменить hardcoded port
ENV MONITORING_PORT=9300
EXPOSE 3333 3334 3335 ${MONITORING_PORT}

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost:${MONITORING_PORT}/health || exit 1
```

**Изменения в config/schema.ts:**
```typescript
monitoring: z.object({
  port: z.number().int().min(1).max(65535).default(9300), // Changed from 9100
}),
```

---

### 1.5 Docker Resource Limits (~30m)

**Проблема:** Нет ограничений ресурсов - контейнер может съесть всю память.

**Файл:** `docker-compose.yml`

```yaml
services:
  pool:
    # ... existing config ...
    deploy:
      resources:
        limits:
          cpus: '2'
          memory: 1G
        reservations:
          cpus: '0.5'
          memory: 256M
```

---

## Checklist

- [x] crypto.randomBytes в connection.ts
- [x] crypto.randomInt в utxo-selector.ts
- [x] express-rate-limit установлен
- [x] Rate limiter middleware добавлен
- [x] .env в .gitignore
- [x] .env удалён из git tracking (уже был настроен)
- [x] Docker MONITORING_PORT унифицирован
- [x] config default port = 9300
- [x] Resource limits в docker-compose
- [x] TypeScript check проходит
- [ ] Unit tests проходят (требует ручного запуска)

---

## Критические файлы

- `src/stratum/connection.ts`
- `src/wallet/application/utxo-selector.ts`
- `src/api/index.ts`
- `Dockerfile`
- `docker-compose.yml`
- `.gitignore`
- `src/config/schema.ts`
