from fastapi import FastAPI, HTTPException, Depends, Header, Path
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
from clickhouse_driver import Client
from datetime import date, datetime
from contextlib import contextmanager
import os
import jwt
from jwt import PyJWTError
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="BionicPRO Analytics API", version="2.0.0 (ClickHouse)")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

KEYCLOAK_URL = os.getenv('KEYCLOAK_URL', 'http://localhost:8080')
KEYCLOAK_REALM = os.getenv('KEYCLOAK_REALM', 'prosthesis-realm')
KEYCLOAK_CLIENT_ID = os.getenv('KEYCLOAK_CLIENT_ID', 'prosthesis-api')
KEYCLOAK_CLIENT_SECRET = os.getenv('KEYCLOAK_CLIENT_SECRET', 'xK9mP2vQwR8tY5nB7hJ3cF6dG4sL1mN9q')

class ReportResponse(BaseModel):
    customer_id: int
    customer_name: str
    prosthesis_type: str
    report_period: str
    avg_response_time: float
    total_movements: int
    battery_avg_level: float
    signal_quality_avg: float
    actuator_issues: int
    sensor_issues: int
    battery_issues: int

class KeycloakUser(BaseModel):
    user_id: str
    username: str
    email: str
    roles: List[str]

class UserIDResponse(BaseModel):
    id: str

clickhouse_client: Optional[Client] = None

def get_clickhouse_client() -> Client:
    global clickhouse_client
    if clickhouse_client is None:
        try:
            clickhouse_client = Client(
                host=os.getenv("CLICKHOUSE_HOST", "clickhouse"),
                port=int(os.getenv("CLICKHOUSE_PORT", 9000)),
                user=os.getenv("CLICKHOUSE_USER", "default"),
                password=os.getenv("CLICKHOUSE_PASSWORD", ""),
                database=os.getenv("CLICKHOUSE_DB", "bionicpro"),
                settings={"use_numpy": False}
            )
            logger.info("Connected to ClickHouse successfully")
        except Exception as e:
            logger.error(f"Failed to connect to ClickHouse: {e}")
            raise
    return clickhouse_client

@contextmanager
def clickhouse_connection():
    client = get_clickhouse_client()
    try:
        yield client
    except Exception as e:
        logger.error(f"ClickHouse query error: {e}")
        raise

def verify_keycloak_token(token: str) -> KeycloakUser:
    try:
        payload = jwt.decode(token, options={"verify_signature": False}, algorithms=["RS256", "HS256"])
        user_id = payload.get("sub")
        username = payload.get("preferred_username")
        email = payload.get("email")
        roles = []
        if KEYCLOAK_CLIENT_ID in payload.get("resource_access", {}):
            roles = payload["resource_access"][KEYCLOAK_CLIENT_ID].get("roles", [])
        roles.extend(payload.get("realm_access", {}).get("roles", []))
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token: no user_id")
        logger.info(f"Authenticated user: {username}, roles: {roles}")
        return KeycloakUser(user_id=user_id, username=username or "", email=email or "", roles=roles)
    except PyJWTError as e:
        logger.error(f"JWT error: {e}")
        raise HTTPException(status_code=401, detail="Invalid token")

def get_current_user(authorization: str = Header(None)) -> KeycloakUser:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authorization header required")
    token = authorization.replace("Bearer ", "")
    return verify_keycloak_token(token)

@app.on_event("startup")
async def startup_event():
    get_clickhouse_client()

@app.get("/")
async def root():
    return {"message": "BionicPRO Analytics API (ClickHouse)", "version": "2.0.0"}

@app.get("/health")
async def health_check():
    try:
        with clickhouse_connection() as client:
            result = client.execute("SELECT 1")
        return {"status": "healthy", "clickhouse": "connected", "timestamp": datetime.now()}
    except Exception as e:
        logger.error(f"Health check failed: {e}")
        return {"status": "unhealthy", "clickhouse_error": str(e)}

@app.get("/admin/users", response_model=List[UserIDResponse])
async def get_users_list(current_user: KeycloakUser = Depends(get_current_user)):
    if "administrator" not in current_user.roles:
        raise HTTPException(status_code=403, detail="Access denied. Required role: administrator")

    with clickhouse_connection() as client:
        query = """
            SELECT DISTINCT CAST(customer_name AS String) AS id
            FROM analytics_dashboard
            ORDER BY id
        """
        result = client.execute(query)
        users = [{"id": row[0]} for row in result]
        return users

@app.get("/reports/{user_name}", response_model=ReportResponse)
async def get_user_report(
    user_name: str = Path(..., title="The name of the user to get the report for"),
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: KeycloakUser = Depends(get_current_user)
):
    if "device_user" not in current_user.roles and "administrator" not in current_user.roles:
        logger.warning(f"User {current_user.username} has insufficient roles: {current_user.roles}")
        raise HTTPException(
            status_code=403,
            detail="Access denied. Required role: device_user or administrator"
        )
    
    if user_name != current_user.username and "administrator" not in current_user.roles:
        raise HTTPException(status_code=403, detail="Access denied: you can only access your own report")
    
    logger.info(f"Generating report for customer_name={user_name}")

    with clickhouse_connection() as client:
        query = f"""
            SELECT
                customer_id,
                customer_name,
                prosthesis_type,
                MIN(event_date) AS period_start,
                MAX(event_date) AS period_end,
                AVG(avg_response_time) AS avg_response_time,
                SUM(total_movements) AS total_movements,
                AVG(battery_avg_level) AS battery_avg_level,
                AVG(signal_quality_avg) AS signal_quality_avg,
                SUM(actuator_issues) AS actuator_issues,
                SUM(sensor_issues) AS sensor_issues,
                SUM(battery_issues) AS battery_issues
            FROM analytics_dashboard
            WHERE customer_name = %(customer_name)s
        """
        params = {"customer_name": user_name}
        if start_date:
            query += " AND event_date >= %(start_date)s"
            params["start_date"] = start_date
        if end_date:
            query += " AND event_date <= %(end_date)s"
            params["end_date"] = end_date
        query += " GROUP BY customer_id, customer_name, prosthesis_type"
        result = client.execute(query, params)
        if not result:
            raise HTTPException(status_code=404, detail="No report found")
        record = result[0]
        return ReportResponse(
            customer_id=record[0],
            customer_name=record[1],
            prosthesis_type=record[2],
            report_period=f"{record[3]} - {record[4]}",
            avg_response_time=float(record[5] or 0),
            total_movements=int(record[6] or 0),
            battery_avg_level=float(record[7] or 0),
            signal_quality_avg=float(record[8] or 0),
            actuator_issues=int(record[9] or 0),
            sensor_issues=int(record[10] or 0),
            battery_issues=int(record[11] or 0),
        )

@app.get("/debug/tables")
async def debug_tables():
    try:
        with clickhouse_connection() as client:
            tables = client.execute("SHOW TABLES")
            count = client.execute("SELECT count() FROM analytics_dashboard")[0][0]
        return {"tables": [t[0] for t in tables], "analytics_dashboard_count": count}
    except Exception as e:
        logger.error(f"Debug error: {e}")
        return {"error": str(e)}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, reload=True)
