import { redirect } from '@web/core/utils/urls';
import { rpc } from "@web/core/network/rpc";

export async function updateShopContent({
    url,
    searchParams,
    services,
}) {
    const targetUrl = `${url.pathname}?${searchParams.toString()}`;
    const isOffcanvas = !!document.querySelector('#o_wsale_offcanvas.show');
    if(!isOffcanvas){
        redirect(targetUrl);
        return;
    }

    const productGridWrapper = document.querySelector('.o_wsale_products_grid_table_wrapper');
    productGridWrapper?.classList.add('opacity-50');

    try {
        const paramsObject = Object.fromEntries(searchParams.entries());
        const data = await rpc(`${url.pathname}/product_reload`, paramsObject);

        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = data.html;

        const newSidebar = tempDiv.querySelector('#products_grid_before');
        const currentSidebar = document.querySelector('#products_grid_before');

        if (newSidebar && currentSidebar) {
            currentSidebar.innerHTML = newSidebar.innerHTML;
        }

        const newGrid = tempDiv.querySelector('.o_wsale_products_grid_table');
        const currentGrid = document.querySelector('.o_wsale_products_grid_table');

        if (!currentGrid || !newGrid) {
            redirect(targetUrl);
        }
        const shopPageEl = document.querySelector('.o_wsale_products_page');
        services?.['public.interactions']?.stopInteractions(shopPageEl);

        currentGrid.innerHTML = newGrid.innerHTML;

        const newPager = tempDiv.querySelector('.products_pager');
        const currentPager = document.querySelector('.products_pager');

        if (currentPager && newPager) {
            currentPager.innerHTML = newPager.innerHTML;
        }

        const offcanvas = document.querySelector('.o_website_offcanvas');
        const newOffcanvas = tempDiv.querySelector('.o_website_offcanvas');

        if (offcanvas && newOffcanvas) {
            offcanvas.innerHTML = newOffcanvas.innerHTML;
        }

        const applyBtn = document.querySelector('#o_wsale_offcanvas_product_count');
        if (applyBtn) {
            applyBtn.innerHTML = `${data.count}`
        }

        window.history.pushState({}, '', targetUrl);
        services?.['public.interactions']?.startInteractions(shopPageEl);

        return data;

    } catch (error) {
        console.warn('[shop_product_reload] update failed:', error);

        redirect(targetUrl);

    } finally {
        productGridWrapper?.classList.remove('opacity-50');
    }
}
