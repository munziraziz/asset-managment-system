import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  useGetAssetsQuery,
  useCreateAssetMutation,
  useUpdateAssetMutation,
  useDeleteAssetMutation,
} from '../features/assets/assetsApi';
import { useGetCategoriesQuery } from '../features/categories/categoriesApi';
import { useGetVendorsQuery } from '../features/vendors/vendorsApi';
import { useGetLocationsQuery } from '../features/locations/locationsApi';
import { useGetDepartmentsQuery } from '../features/departments/departmentsApi';
import {
  Button,
  Input,
  Modal,
  PageHeader,
  Pagination,
  Panel,
  SearchInput,
  Select,
  StatusPill,
  Table,
  Tabs,
  usePagination,
  IconClose,
  IconEdit,
  IconPlus,
  IconTrash,
} from '../components/ui';
import { formatDate, locationLabel, matches } from '../utils/format';
import { notify } from '../components/ui/notify';

const STATUSES = ['Available', 'Assigned', 'Under Maintenance', 'Retired'];
const EMPTY_FORM = {
  asset_tag: '',
  serial_number: '',
  status: 'Available',
  purchase_date: '',
  category_id: '',
  vendor_id: '',
  location_id: '',
  dept_id: '',
};

const AssetsPage = () => {
  const { data: assets, isLoading } = useGetAssetsQuery();
  const { data: categories } = useGetCategoriesQuery();
  const { data: vendors } = useGetVendorsQuery();
  const { data: locations } = useGetLocationsQuery();
  const { data: departments } = useGetDepartmentsQuery();

  const [createAsset, { isLoading: isCreating }] = useCreateAssetMutation();
  const [updateAsset, { isLoading: isUpdating }] = useUpdateAssetMutation();
  const [deleteAsset] = useDeleteAssetMutation();
  const [editId, setEditId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState(EMPTY_FORM);

  // Filters live in the address bar, so the top-bar search and the Overview charts can link here.
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const status = params.get('status') || 'all';
  const deptFilter = params.get('dept') || '';
  const categoryFilter = params.get('category') || '';

  useEffect(() => {
    setSearch(params.get('q') || '');
  }, [params]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value && value !== 'all') next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editId) {
        await updateAsset({ id: editId, data: formData }).unwrap();
        notify.success('Asset updated successfully!');
      } else {
        await createAsset(formData).unwrap();
        notify.success('Asset created successfully!');
      }
      resetForm();
    } catch (err) {
      notify.error(err?.data?.message || err?.data?.error || 'Operation failed');
    }
  };

  const resetForm = () => {
    setFormData(EMPTY_FORM);
    setEditId(null);
    setShowForm(false);
  };

  const openCreate = () => {
    setFormData(EMPTY_FORM);
    setEditId(null);
    setShowForm(true);
  };

  const handleEdit = (asset) => {
    let formattedDate = '';
    if (asset.purchase_date) {
      formattedDate = asset.purchase_date.split('T')[0];
    }
    setFormData({
      asset_tag: asset.asset_tag,
      serial_number: asset.serial_number || '',
      status: asset.status || 'Available',
      purchase_date: formattedDate,
      category_id: asset.category_id || '',
      vendor_id: asset.vendor_id || '',
      location_id: asset.location_id || '',
      dept_id: asset.dept_id || '',
    });
    setEditId(asset.asset_id);
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this asset?')) {
      try {
        await deleteAsset(id).unwrap();
        notify.success('Asset deleted!');
      } catch (err) {
        notify.error(err?.data?.message || 'Failed to delete');
      }
    }
  };

  // Look-up tables: id -> name
  const maps = useMemo(() => {
    const byId = (list, key, label) => new Map((list || []).map((x) => [String(x[key]), label(x)]));
    return {
      category: byId(categories, 'category_id', (c) => c.category_name),
      vendor: byId(vendors, 'vendor_id', (v) => v.vendor_name),
      location: byId(locations, 'location_id', (l) => locationLabel(l)),
      dept: byId(departments, 'department_id', (d) => d.department_name),
    };
  }, [categories, vendors, locations, departments]);

  const allAssets = Array.isArray(assets) ? assets : [];
  const statusCount = (s) => allAssets.filter((a) => String(a.status || '').toLowerCase() === s.toLowerCase()).length;

  const rows = useMemo(
    () =>
      allAssets
        .map((a) => ({
          ...a,
          categoryName: maps.category.get(String(a.category_id)) || '—',
          vendorName: maps.vendor.get(String(a.vendor_id)) || '—',
          locationName: maps.location.get(String(a.location_id)) || '—',
          deptName: maps.dept.get(String(a.dept_id)) || '—',
        }))
        .filter((a) => status === 'all' || String(a.status || '').toLowerCase() === status.toLowerCase())
        .filter((a) => !deptFilter || String(a.dept_id) === deptFilter)
        .filter((a) => !categoryFilter || String(a.category_id) === categoryFilter)
        .filter((a) =>
          matches(search, a.asset_tag, a.serial_number, a.status, a.categoryName, a.vendorName, a.deptName, a.locationName)
        )
        .sort((a, b) => String(a.asset_tag).localeCompare(String(b.asset_tag))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assets, maps, status, deptFilter, categoryFilter, search]
  );
  const paging = usePagination(rows);

  const columns = [
    { key: 'asset_tag', label: 'Asset tag', className: 'font-semibold whitespace-nowrap' },
    { key: 'serial_number', label: 'Serial number', render: (a) => a.serial_number || '—', className: 'whitespace-nowrap' },
    { key: 'categoryName', label: 'Category' },
    { key: 'vendorName', label: 'Vendor' },
    { key: 'locationName', label: 'Location', className: 'min-w-40' },
    { key: 'deptName', label: 'Department' },
    { key: 'status', label: 'Status', render: (a) => <StatusPill status={a.status} /> },
    { key: 'purchase_date', label: 'Purchased', render: (a) => formatDate(a.purchase_date), className: 'whitespace-nowrap' },
  ];

  const activeChips = [
    deptFilter && { key: 'dept', label: `Department: ${maps.dept.get(deptFilter) || '…'}` },
    categoryFilter && { key: 'category', label: `Category: ${maps.category.get(categoryFilter) || '…'}` },
  ].filter(Boolean);

  const set = (key) => (e) => setFormData({ ...formData, [key]: e.target.value });

  return (
    <div>
      <PageHeader
        title="Asset register"
        description="Register and review assets using their tag, serial number, lifecycle status and master-data references."
        actions={
          <Button size="lg" icon={IconPlus} onClick={openCreate}>
            Create asset
          </Button>
        }
      />

      <Panel
        title="Registered assets"
        subtitle={isLoading ? 'Loading…' : `${rows.length} of ${allAssets.length} assets in the register`}
        toolbar={
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setParam('q', v);
            }}
            placeholder="Search tag, serial or status"
          />
        }
      >
        <div className="flex flex-wrap items-center gap-3 px-6 pb-4">
          <Tabs
            value={status}
            onChange={(v) => setParam('status', v)}
            items={[
              { value: 'all', label: 'All', count: allAssets.length },
              ...STATUSES.map((s) => ({ value: s, label: s, count: statusCount(s) })),
            ]}
          />
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-full bg-brand/10 py-1 pr-1 pl-3 text-xs font-semibold text-brand"
            >
              {chip.label}
              <button
                type="button"
                onClick={() => setParam(chip.key, '')}
                aria-label="Remove filter"
                className="rounded-full p-0.5 hover:bg-brand/15"
              >
                <IconClose size={14} />
              </button>
            </span>
          ))}
        </div>

        <Table
          columns={columns}
          data={isLoading ? [] : paging.pageRows}
          rowKey={(a) => a.asset_id}
          emptyText={isLoading ? 'Loading assets…' : 'No assets match these filters.'}
          actions={(a) => (
            <>
              <Button variant="ghost" size="sm" icon={IconEdit} onClick={() => handleEdit(a)}>
                Edit
              </Button>
              <Button variant="danger-ghost" size="sm" icon={IconTrash} onClick={() => handleDelete(a.asset_id)}>
                Delete
              </Button>
            </>
          )}
        />
        <Pagination {...paging} />
      </Panel>

      <Modal
        open={showForm}
        onClose={resetForm}
        size="lg"
        title={editId ? 'Edit asset' : 'Create asset'}
        description={editId ? 'Update the details or change the lifecycle status.' : 'Fields marked * are required.'}
      >
        <form onSubmit={handleSubmit}>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Input label="Asset tag *" name="asset_tag" required value={formData.asset_tag} onChange={set('asset_tag')} />
            <Input label="Serial number" name="serial_number" value={formData.serial_number} onChange={set('serial_number')} />
            <Input
              label="Purchase date"
              name="purchase_date"
              type="date"
              value={formData.purchase_date}
              onChange={set('purchase_date')}
            />
            <Select label="Status" name="status" value={formData.status} onChange={set('status')}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
            <Select label="Category *" name="category_id" required value={formData.category_id} onChange={set('category_id')}>
              <option value="">Select category</option>
              {categories?.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {c.category_name}
                </option>
              ))}
            </Select>
            <Select label="Vendor *" name="vendor_id" required value={formData.vendor_id} onChange={set('vendor_id')}>
              <option value="">Select vendor</option>
              {vendors?.map((v) => (
                <option key={v.vendor_id} value={v.vendor_id}>
                  {v.vendor_name}
                </option>
              ))}
            </Select>
            <Select label="Location *" name="location_id" required value={formData.location_id} onChange={set('location_id')}>
              <option value="">Select location</option>
              {locations?.map((l) => (
                <option key={l.location_id} value={l.location_id}>
                  {locationLabel(l)}
                </option>
              ))}
            </Select>
            <Select label="Department *" name="dept_id" required value={formData.dept_id} onChange={set('dept_id')}>
              <option value="">Select department</option>
              {departments?.map((d) => (
                <option key={d.department_id} value={d.department_id}>
                  {d.department_name}
                </option>
              ))}
            </Select>
          </div>
          <div className="mt-5 flex justify-end gap-3">
            <Button variant="secondary" onClick={resetForm}>
              Cancel
            </Button>
            <Button type="submit" disabled={isCreating || isUpdating}>
              {isCreating || isUpdating ? 'Saving…' : editId ? 'Save changes' : 'Create asset'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AssetsPage;
