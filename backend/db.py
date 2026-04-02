from sqlalchemy import create_engine, Column, String, Float, Integer, DateTime, JSON, Text, Enum as SAEnum
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from datetime import datetime
import enum
import os
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://abtest:abtest@localhost:5432/abtest")

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class TestType(str, enum.Enum):
    proportions = "proportions"
    continuous = "continuous"
    multivariant = "multivariant"
    sequential = "sequential"


class ExperimentStatus(str, enum.Enum):
    draft = "draft"
    running = "running"
    completed = "completed"


class Experiment(Base):
    __tablename__ = "experiments"

    id = Column(String, primary_key=True)
    name = Column(String, nullable=False)
    description = Column(Text)
    test_type = Column(SAEnum(TestType), nullable=False)
    metric_column = Column(String, nullable=False)
    variant_column = Column(String, nullable=False)
    control_variant = Column(String, nullable=False)
    alpha = Column(Float, default=0.05)
    power = Column(Float, default=0.80)
    status = Column(SAEnum(ExperimentStatus), default=ExperimentStatus.draft)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    results = Column(JSON, nullable=True)
    sample_data = Column(JSON, nullable=True)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    Base.metadata.create_all(bind=engine)