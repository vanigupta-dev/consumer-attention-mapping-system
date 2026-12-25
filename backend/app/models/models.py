import uuid
from typing import Optional, Any
from sqlalchemy import String, ForeignKey, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.db import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(50), default="StoreManager")  # SuperAdmin, StoreManager, Analyst


class Store(Base):
    __tablename__ = "stores"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    location: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    shelves: Mapped[list["Shelf"]] = relationship(
        "Shelf", back_populates="store", cascade="all, delete-orphan"
    )


class Shelf(Base):
    __tablename__ = "shelves"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    store_id: Mapped[str] = mapped_column(String(36), ForeignKey("stores.id"), nullable=False)
    shelf_name: Mapped[str] = mapped_column(String(255), nullable=False)
    zones: Mapped[Optional[Any]] = mapped_column(JSON, nullable=True)  # [{"zone_id": 1, "name": "Aisle 3", "coordinates": [[x1, y1], [x2, y2]]}]

    store: Mapped["Store"] = relationship("Store", back_populates="shelves")