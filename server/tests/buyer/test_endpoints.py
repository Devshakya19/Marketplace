import pytest
from httpx import AsyncClient

from repalis.auth.scope import Scope
from repalis.models import Customer, Organization, Product, User
from tests.fixtures.auth import AuthSubjectFixture
from tests.fixtures.database import SaveFixture
from tests.fixtures.random_objects import create_customer, create_order, create_product


@pytest.mark.anyio
class TestBuyerEndpoints:
    async def test_anonymous_rejected(self, client: AsyncClient) -> None:
        response = await client.get("/v1/buyer/orders")
        assert response.status_code == 401

    @pytest.mark.auth(AuthSubjectFixture(scopes={Scope.user_read}))
    async def test_lists_orders_for_linked_and_verified_email_customers(
        self,
        client: AsyncClient,
        save_fixture: SaveFixture,
        user: User,
        organization: Organization,
        organization_second: Organization,
    ) -> None:
        user.email_verified = True
        await save_fixture(user)

        product_a: Product = await create_product(
            save_fixture, organization=organization, recurring_interval=None
        )
        product_b: Product = await create_product(
            save_fixture, organization=organization_second, recurring_interval=None
        )

        # Customer 1: explicitly linked via user_id (even with different email)
        cust_linked: Customer = await create_customer(
            save_fixture,
            organization=organization,
            email="old-email@example.com",
        )
        cust_linked.user_id = user.id
        await save_fixture(cust_linked)
        # Customer 2: legacy/guest customer matching verified email with user_id=None
        cust_email: Customer = await create_customer(
            save_fixture,
            organization=organization_second,
            email=user.email,
        )
        # Customer 3: another buyer — must never leak
        cust_other: Customer = await create_customer(
            save_fixture,
            organization=organization,
            email="someone-else@example.com",
        )

        order_1 = await create_order(save_fixture, product=product_a, customer=cust_linked)
        order_2 = await create_order(save_fixture, product=product_b, customer=cust_email)
        order_other = await create_order(
            save_fixture, product=product_a, customer=cust_other
        )

        response = await client.get("/v1/buyer/orders")
        assert response.status_code == 200
        ids = {item["id"] for item in response.json()["items"]}
        assert str(order_1.id) in ids
        assert str(order_2.id) in ids
        assert str(order_other.id) not in ids

        own_detail = await client.get(f"/v1/buyer/orders/{order_1.id}")
        assert own_detail.status_code == 200

        other_detail = await client.get(f"/v1/buyer/orders/{order_other.id}")
        assert other_detail.status_code == 404

    @pytest.mark.auth(AuthSubjectFixture(scopes={Scope.user_read}))
    async def test_lists_subscriptions_benefits_meters_wallets(
        self,
        client: AsyncClient,
    ) -> None:
        for path in (
            "/v1/buyer/subscriptions",
            "/v1/buyer/benefit-grants",
            "/v1/buyer/meters",
            "/v1/buyer/wallets",
        ):
            res = await client.get(path)
            assert res.status_code == 200
            assert "items" in res.json()

    async def test_public_marketplace_lists_active_sellers_and_products(
        self,
        client: AsyncClient,
        save_fixture: SaveFixture,
        organization: Organization,
    ) -> None:
        product: Product = await create_product(
            save_fixture, organization=organization, recurring_interval=None
        )
        sellers_res = await client.get("/v1/marketplace/sellers")
        assert sellers_res.status_code == 200
        assert any(s["id"] == str(organization.id) for s in sellers_res.json()["items"])

        products_res = await client.get("/v1/marketplace/products")
        assert products_res.status_code == 200
        assert any(p["id"] == str(product.id) for p in products_res.json()["items"])
