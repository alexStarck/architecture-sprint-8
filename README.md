# Prosthesis Analytics System

Система аналитики протезов с ETL-процессом и веб-интерфейсом.

## Компоненты

- Frontend: React + TypeScript, Keycloak (PKCE)
- Backend: FastAPI, ClickHouse, JWT валидация
- Airflow: ETL CRM + телеметрия → ClickHouse
- Keycloak: Identity Provider
- ClickHouse: OLAP витрина

## Задачи

**Задача 1:** Архитектура управления учётными данными
- C4 диаграмма: `Task1/BionicPRO_C4_model.drawio`
- Описание: `Task1/README.md`

**Задача 2:** PKCE безопасность
- Frontend: `pkceMethod: 'S256'`
- Keycloak: `pkce.code.challenge.method: "S256"`

**Задача 3:** Сервис отчётов
- Архитектура: `Task2/BionicPRO_C4_model.drawio`
- Airflow DAG: `airflow/dags/dag_sample.py` (расписание: `0 2 * * *`)
- Backend API: `backend/main.py` (`/reports/{user_name}`, `/admin/users`)
- Frontend: `frontend/src/components/ReportPage.tsx`
- Доступ: только свой отчёт (администратор - все)

## Запуск

```bash
docker-compose up -d
```

- Frontend: http://localhost:3000
- Backend: http://localhost:8000
- Keycloak: http://localhost:8080
- Airflow: http://localhost:8090

**Учётные данные:** Keycloak и Airflow - `admin`/`admin`
