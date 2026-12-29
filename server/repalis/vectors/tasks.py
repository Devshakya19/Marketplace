import uuid

from repalis.worker import AsyncSessionMaker, TaskPriority, actor

from .service import vector_service


@actor(actor_name="vectors.index_product", priority=TaskPriority.LOW)
async def index_product(product_id: uuid.UUID) -> None:
    async with AsyncSessionMaker() as session:
        await vector_service.index_product(session, product_id)
        await session.commit()
