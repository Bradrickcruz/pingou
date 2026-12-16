# Build Reference — tabelas de stack e padrões de código

Material de consulta do **Modo BUILD**. Leia a seção relevante quando for propor uma stack ou
escrever um trecho — não precisa carregar tudo. Índice:

1. Seleção de framework HTTP
2. Seleção de banco de dados
3. Seleção de ORM / query layer
4. Seleção de estilo de API
5. Seleção de auth
6. Padrões de código (erros, resposta, validação, auth, context/goroutines)
7. Estrutura de projeto + main.go
8. Testes
9. Tooling (segurança, logging, jobs, migrations)

---

## 1. Seleção de framework HTTP (2025/2026)

| Cenário                                | Framework                   | Por quê                                                        |
| -------------------------------------- | --------------------------- | ------------------------------------------------------------- |
| **Máxima performance, baixo overhead** | **Stdlib `net/http` + Chi** | Zero deps extras, Chi é roteador leve compatível com stdlib   |
| **API REST rápida de construir**       | **Gin**                     | Mais popular, ótima DX, middleware rico, performance excelente |
| **Performance extrema**                | **Fiber**                   | Baseado em fasthttp, mais rápido que Gin, syntax tipo Express  |
| **Minimalismo moderno**                | **Echo**                    | Middleware clean, bom suporte a OpenAPI, fácil de aprender     |
| **gRPC / Protobuf**                    | **gRPC-Go**                 | Performance e contrato forte entre serviços                    |
| **GraphQL**                            | **gqlgen**                  | Code-first, type-safe, geração a partir de schema SDL          |
| **Serverless**                         | **Stdlib + adapter**        | `aws-lambda-go` ou adapter Cloud Run — handler desacoplado     |

```go
// ✅ Stdlib + Chi — padrão para APIs limpas e testáveis
r := chi.NewRouter()
r.Use(middleware.Logger, middleware.Recoverer, middleware.RealIP)
r.Route("/api/v1", func(r chi.Router) {
    r.Use(AuthMiddleware)
    r.Get("/users", h.ListUsers)
    r.Post("/users", h.CreateUser)
    r.Route("/users/{id}", func(r chi.Router) {
        r.Use(h.UserCtx)
        r.Get("/", h.GetUser)
        r.Put("/", h.UpdateUser)
        r.Delete("/", h.DeleteUser)
    })
})
```

```go
// ✅ Gin — quando DX e ecossistema de middleware pesam mais
r := gin.New()
r.Use(gin.Logger(), gin.Recovery(), cors.Default())
v1 := r.Group("/api/v1")
{
    v1.Use(AuthMiddleware())
    users := v1.Group("/users")
    {
        users.GET("", h.ListUsers)
        users.POST("", h.CreateUser)
        users.GET("/:id", h.GetUser)
    }
}
```

## 2. Seleção de banco de dados

| Cenário                     | Recomendação                       | Por quê                                     |
| --------------------------- | ---------------------------------- | ------------------------------------------- |
| SaaS com relações complexas | **PostgreSQL** (pgx/v5)            | ACID, JSONB, full-text search, extensões    |
| Edge / baixa latência       | **SQLite** (modernc ou go-sqlite3) | Zero infra, ótimo para embarcado ou edge    |
| Deploy serverless           | **Neon** (PostgreSQL serverless)   | Branch por PR, cold start rápido            |
| Cache / Filas / Pub-Sub     | **Redis** (go-redis/v9)            | In-memory, estruturas de dados ricas        |
| Busca vetorial / AI         | **pgvector** + PostgreSQL          | Embeddings nativos no Postgres              |

## 3. Seleção de ORM / query layer

| Cenário                      | Ferramenta         | Por quê                                                          |
| ---------------------------- | ------------------ | ---------------------------------------------------------------- |
| **Melhor tipo de segurança** | **sqlc**           | Gera código Go a partir de SQL puro. Zero reflection. Valida em CI. |
| **Driver performático**      | **pgx/v5 direto**  | Controle total sobre PostgreSQL                                  |
| **DX rápida, MVP**           | **GORM**           | ActiveRecord-like. Bom para protótipo, cuidado com N+1 e magia   |
| **Query builder tipado**     | **Squirrel**       | SQL dinâmico sem ORM pesado                                      |
| **SQLite**                   | **modernc-sqlite** | CGO-free, puro Go, ótimo para testes e apps embarcados           |

## 4. Seleção de estilo de API

| Cenário                              | Recomendação                      | Por quê                                    |
| ------------------------------------ | --------------------------------- | ------------------------------------------ |
| API pública, ampla compatibilidade   | **REST + OpenAPI (swaggo)**       | Universal, cacheável, bem compreendido     |
| Comunicação interna entre serviços    | **gRPC + Protobuf**               | Contrato forte, performance, streaming     |
| Queries complexas, múltiplos clients | **GraphQL (gqlgen)**              | Client-driven, reduz over-fetching         |
| Real-time, event-driven              | **WebSocket (gorilla/websocket)** | Bidirecional, baixa latência               |
| Server-to-client streaming           | **SSE**                           | Mais simples que WebSocket p/ stream unidirecional |

## 5. Seleção de auth

| Cenário                    | Recomendação                          | Por quê                            |
| -------------------------- | ------------------------------------- | ---------------------------------- |
| API stateless (SPA/mobile) | **JWT** (golang-jwt/jwt/v5)           | Sem sessão server-side, escalável  |
| Web app tradicional        | **Sessão** (gorilla/sessions + Redis) | Simples, seguro com cookies httpOnly |
| OAuth / Social login       | **goth**                              | Múltiplos providers, bem mantido   |
| Enterprise / Managed       | **Auth0** ou **Clerk** com SDK Go     | Serviço gerenciado, MFA, social    |

---

## 6. Padrões de código

### Tratamento de erros

```go
// ✅ Erros tipados com contexto
type AppError struct {
    Code    string `json:"code"`
    Message string `json:"message"`
    Status  int    `json:"-"`
}
func (e *AppError) Error() string { return e.Message }

var (
    ErrNotFound     = &AppError{Code: "NOT_FOUND", Message: "resource not found", Status: 404}
    ErrUnauthorized = &AppError{Code: "UNAUTHORIZED", Message: "authentication required", Status: 401}
    ErrValidation   = &AppError{Code: "VALIDATION_ERROR", Status: 400}
)

// ✅ Wrap com contexto na fronteira
func (s *UserService) GetByID(ctx context.Context, id uuid.UUID) (*User, error) {
    user, err := s.repo.FindByID(ctx, id)
    if err != nil {
        if errors.Is(err, sql.ErrNoRows) {
            return nil, ErrNotFound
        }
        return nil, fmt.Errorf("userService.GetByID: %w", err)
    }
    return user, nil
}

// ✅ Handler centralizado de erros
func writeError(w http.ResponseWriter, err error) {
    var appErr *AppError
    if errors.As(err, &appErr) {
        writeJSON(w, appErr.Status, appErr)
        return
    }
    slog.Error("unexpected error", "error", err)
    writeJSON(w, 500, map[string]string{"code": "INTERNAL_ERROR", "message": "internal server error"})
}
```

### Formato de resposta consistente

```go
type Response[T any] struct {
    Status  string `json:"status"`
    Data    T      `json:"data,omitempty"`
    Message string `json:"message,omitempty"`
}
type PaginatedResponse[T any] struct {
    Status string `json:"status"`
    Data   []T    `json:"data"`
    Meta   Meta   `json:"meta"`
}
type Meta struct {
    Page  int `json:"page"`
    Limit int `json:"limit"`
    Total int `json:"total"`
}
func writeJSON(w http.ResponseWriter, status int, v any) {
    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(status)
    if err := json.NewEncoder(w).Encode(v); err != nil {
        slog.Error("failed to encode response", "error", err)
    }
}
```

### Validação de input

```go
type CreateUserRequest struct {
    Name     string `json:"name"     validate:"required,min=2,max=100"`
    Email    string `json:"email"    validate:"required,email"`
    Password string `json:"password" validate:"required,min=8"`
    Role     string `json:"role"     validate:"required,oneof=admin user viewer"`
}
var validate = validator.New()

func decodeAndValidate[T any](r *http.Request) (T, error) {
    var v T
    if err := json.NewDecoder(r.Body).Decode(&v); err != nil {
        return v, fmt.Errorf("invalid JSON: %w", err)
    }
    if err := validate.Struct(v); err != nil {
        return v, err
    }
    return v, nil
}
```

### Auth (middleware + extração type-safe)

```go
func AuthMiddleware(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        token := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
        if token == "" {
            writeError(w, ErrUnauthorized)
            return
        }
        claims, err := verifyToken(token)
        if err != nil {
            writeError(w, ErrUnauthorized)
            return
        }
        ctx := context.WithValue(r.Context(), contextKeyUser, claims)
        next.ServeHTTP(w, r.WithContext(ctx))
    })
}

type contextKey string
const contextKeyUser contextKey = "user"

func UserFromContext(ctx context.Context) (*Claims, bool) {
    claims, ok := ctx.Value(contextKeyUser).(*Claims)
    return claims, ok
}
```

### Context e goroutines

```go
// ✅ Sempre propague context em I/O
func (r *UserRepository) FindByID(ctx context.Context, id uuid.UUID) (*User, error) {
    row := r.db.QueryRowContext(ctx, `SELECT id, name, email FROM users WHERE id = $1`, id)
    var u User
    if err := row.Scan(&u.ID, &u.Name, &u.Email); err != nil {
        return nil, err
    }
    return &u, nil
}

// ✅ Fan-out com errgroup (cancelamento + primeiro erro)
func (s *Service) ProcessBatch(ctx context.Context, items []Item) error {
    g, ctx := errgroup.WithContext(ctx)
    for _, item := range items {
        item := item
        g.Go(func() error { return s.processItem(ctx, item) })
    }
    return g.Wait()
}
```

---

## 7. Estrutura de projeto + main.go

Padrão em camadas (flat, sem `/pkg`). Note a direção: `handler` → `service` → `repository`;
`domain` no centro, sem importar as bordas.

```
myservice/
├── cmd/api/main.go          # Entry point — mínimo, só bootstrap
├── internal/
│   ├── config/config.go     # Config via env (envconfig ou godotenv)
│   ├── handler/             # HTTP handlers (thin — delega para service)
│   ├── service/             # Lógica de negócio
│   ├── repository/          # Acesso a dados
│   ├── domain/              # Entidades, interfaces, DTOs
│   └── db/{migrations,queries}/
├── api/openapi.yaml
├── Makefile
├── go.mod
└── .env.example
```

```go
// ✅ main.go — bootstrap + graceful shutdown
func main() {
    cfg, err := config.Load()
    if err != nil { log.Fatalf("config: %v", err) }

    db, err := db.Connect(cfg.DatabaseURL)
    if err != nil { log.Fatalf("db: %v", err) }
    defer db.Close()

    repo := repository.NewUserRepository(db)
    svc := service.NewUserService(repo)
    h := handler.New(svc)

    srv := &http.Server{
        Addr:         ":" + cfg.Port,
        Handler:      h.Routes(),
        ReadTimeout:  10 * time.Second,
        WriteTimeout: 10 * time.Second,
        IdleTimeout:  120 * time.Second,
    }

    ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
    defer stop()

    go func() {
        slog.Info("server started", "addr", srv.Addr)
        if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
            slog.Error("server error", "error", err)
            os.Exit(1)
        }
    }()

    <-ctx.Done()
    slog.Info("shutting down...")
    shutdownCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
    defer cancel()
    srv.Shutdown(shutdownCtx)
}
```

---

## 8. Testes

| Camada          | Ferramenta               | O que testar                         |
| --------------- | ------------------------ | ------------------------------------ |
| **Unit**        | `testing` + `testify`    | Services, funções puras              |
| **Integration** | `testing` + `httptest`   | Handlers, middleware, fluxos de auth |
| **DB**          | `testcontainers-go`      | Queries reais contra banco real      |
| **E2E**         | `httptest` + script      | Fluxos completos de usuário          |

```go
// ✅ Table-driven — padrão idiomático
func TestUserService_GetByID(t *testing.T) {
    tests := []struct {
        name    string
        id      uuid.UUID
        mock    func(*MockUserRepo)
        want    *domain.User
        wantErr error
    }{
        {
            name: "returns user when found",
            id:   testUserID,
            mock: func(m *MockUserRepo) {
                m.On("FindByID", mock.Anything, testUserID).Return(&domain.User{ID: testUserID}, nil)
            },
            want: &domain.User{ID: testUserID},
        },
        {
            name: "returns ErrNotFound when missing",
            id:   uuid.New(),
            mock: func(m *MockUserRepo) {
                m.On("FindByID", mock.Anything, mock.Anything).Return(nil, sql.ErrNoRows)
            },
            wantErr: ErrNotFound,
        },
    }
    for _, tt := range tests {
        t.Run(tt.name, func(t *testing.T) {
            repo := new(MockUserRepo)
            tt.mock(repo)
            svc := NewUserService(repo)
            got, err := svc.GetByID(context.Background(), tt.id)
            assert.ErrorIs(t, err, tt.wantErr)
            assert.Equal(t, tt.want, got)
        })
    }
}
```

---

## 9. Tooling

### Segurança

| Preocupação        | Solução                                                          |
| ------------------ | ---------------------------------------------------------------- |
| Headers HTTP       | `github.com/unrolled/secure` ou middleware manual                |
| CORS               | `github.com/rs/cors`                                             |
| Rate Limiting      | `golang.org/x/time/rate` ou `github.com/ulule/limiter`           |
| Hash de senha      | `golang.org/x/crypto/bcrypt` (custo 12+) ou `argon2`             |
| JWT                | `github.com/golang-jwt/jwt/v5`                                   |
| SQL Injection      | Queries parametrizadas via ORM/sqlc — NUNCA concatenação         |
| Secrets            | `.env` + `godotenv`, validados no startup — NUNCA hardcode       |
| Validação          | `github.com/go-playground/validator/v10` na boundary da API      |
| Sanitização HTML   | `github.com/microcosm-cc/bluemonday`                             |

### Logging

| Biblioteca     | Quando usar                                                    |
| -------------- | ------------------------------------------------------------- |
| **`log/slog`** | Default desde Go 1.21. Estruturado, zero dep, JSON nativo.    |
| **`zap`**      | Quando logging de alta throughput é crítico.                 |
| **`zerolog`**  | Alternativa leve ao zap, zero allocation.                    |

```go
slog.Info("user created", "user_id", user.ID, "duration_ms", time.Since(start).Milliseconds())
slog.Error("failed to create user", "error", err, "request_id", r.Header.Get("X-Request-ID"))
```

### Jobs e filas

| Biblioteca        | Quando usar                                            |
| ----------------- | ------------------------------------------------------ |
| **asynq**         | Redis-based, robusto, UI de monitoramento              |
| **river**         | PostgreSQL-based, sem Redis extra, tipado, Go-native   |
| **machinery**     | Múltiplos brokers (Redis, AMQP, SQS), mais flexível    |
| **`time.Ticker`** | Cron simples in-process sem persistência               |

### Migrations

| Biblioteca  | Quando usar                                              |
| ----------- | ------------------------------------------------------- |
| **goose**   | Default. SQL ou Go migrations, integra com `embed.FS`   |
| **migrate** | Mais databases, popular em projetos Docker-first        |
| **Atlas**   | Schema-driven com diff automático, integra GORM/Ent     |
