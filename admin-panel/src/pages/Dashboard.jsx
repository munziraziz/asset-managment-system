import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGetEmployeesQuery } from '../features/employees/employeesApi';
import { useGetCategoriesQuery } from '../features/categories/categoriesApi';
import {
  useGetAssetsQuery,
  useCreateAssetMutation,
} from '../features/assets/assetsApi';
import { useGetDepartmentsQuery } from '../features/departments/departmentsApi';
import { useGetVendorsQuery } from '../features/vendors/vendorsApi';
import {
  useGetPendingAdminRequestsQuery,
  useUpdateAdminRequestStatusMutation,
} from '../features/adminRequests/adminRequestsApi';
import { useGetHistoryQuery } from '../features/history/historyApi';
import {
  Button,
  Input,
  Modal,
  PageHeader,
  Panel,
  Select,
  StatusPill,
  Table,
  IconAssign,
  IconPlus,
  IconXCircle,
} from '../components/ui';
import { formatDate } from '../utils/format';
import { buildOverview } from './overview/overviewData';
import { AssetsTab, DepartmentsTab, PeopleTab, RequestsTab } from './overview/OverviewTabs';
import { notify } from '../components/ui/notify';

const TABS = [
  { value: 'assets', label: 'Assets' },
  { value: 'departments', label: 'Departments' },
  { value: 'people', label: 'People' },
  { value: 'requests', label: 'Requests' },
];

const isAvailableStatus = (status) =>
  String(status || '').trim().toLowerCase() === 'available';

const buildAutoAssetTag = (reqItem, deptName, deptId, existingAssets = []) => {
  const deptCode =
    String(deptName || deptId || 'GEN')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'GEN';

  const catCode =
    String(reqItem?.category_name || 'AST')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'AST';

  const prefix = `${deptCode}-${catCode}-`;

  let maxNum = 0;
  if (Array.isArray(existingAssets)) {
    existingAssets.forEach((a) => {
      const tag = String(a.asset_tag || '').toUpperCase();
      if (tag.startsWith(prefix)) {
        const rest = tag.slice(prefix.length);
        const match = rest.match(/(\d+)/);
        if (match) {
          const num = parseInt(match[1], 10);
          if (!Number.isNaN(num) && num > maxNum) {
            maxNum = num;
          }
        }
      }
    });
  }

  const nextNum = String(maxNum + 1).padStart(3, '0');
  return `${prefix}${nextNum}`;
};

const Dashboard = () => {
  const { data: employees } = useGetEmployeesQuery(undefined, { pollingInterval: 3000 });
  const {
    data: assets,
    refetch: refetchAssets,
  } = useGetAssetsQuery(undefined, { pollingInterval: 3000 });
  const { data: departments } = useGetDepartmentsQuery(undefined, { pollingInterval: 3000 });
  const { data: vendors } = useGetVendorsQuery(undefined, { pollingInterval: 3000 });

  const {
    data: pendingAdminRequests = [],
    isLoading: isLoadingAdminReqs,
    refetch: refetchAdminRequests,
  } = useGetPendingAdminRequestsQuery(undefined, { pollingInterval: 3000 });

  const [updateAdminRequestStatus, { isLoading: isUpdatingReq }] =
    useUpdateAdminRequestStatusMutation();
  const [createAsset, { isLoading: isCreatingAsset }] = useCreateAssetMutation();

  const { data: historyData } = useGetHistoryQuery(undefined, { pollingInterval: 3000 });
  const historyLogs = Array.isArray(historyData) ? historyData : [];

  const [activeAdminReq, setActiveAdminReq] = useState(null);
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [newlyCreatedAsset, setNewlyCreatedAsset] = useState(null);
  const [seenRequestIds, setSeenRequestIds] = useState([]);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newAsset, setNewAsset] = useState({
    asset_tag: '',
    serial_number: '',
  });

  const totalUsers = employees?.length || 0;
  const totalManagers =
    employees?.filter((emp) => emp.designation?.toLowerCase().includes('manager')).length || 0;
  const totalEmployees = totalUsers - totalManagers;
  const totalAssets = assets?.length || 0;
  const totalVendors = vendors?.length || 0;
  const totalDepartments = departments?.length || 0;

  const resolveDeptIdForRequest = (item) => {
    if (!item) return '';
    const reqEmp = Array.isArray(employees)
      ? employees.find((e) => {
          const targetEmpId =
            item.rm_employee_id ||
            item.employee_id ||
            item.requester_id ||
            item.rm_id ||
            item.reporting_manager_id;
          if (targetEmpId && String(e.employee_id) === String(targetEmpId)) {
            return true;
          }
          if (item.rm_name) {
            return e.name?.toLowerCase() === String(item.rm_name).toLowerCase();
          }
          return false;
        })
      : null;

    return item?.dept_id || item?.department_id || reqEmp?.department_id || '';
  };

  const resolveDeptName = (deptId) => {
    if (!deptId || !Array.isArray(departments)) return 'Department not specified';
    return (
      departments.find((d) => String(d.department_id) === String(deptId))
        ?.department_name || deptId
    );
  };

  const getMatchingAvailableAssetsForRequest = (item, deptId, assetList, extraCreatedAsset = null) => {
    if (!item) return [];
    const combined = Array.isArray(assetList) ? [...assetList] : [];

    if (extraCreatedAsset && extraCreatedAsset.asset_id) {
      const exists = combined.some(
        (a) => String(a.asset_id) === String(extraCreatedAsset.asset_id)
      );
      if (!exists) {
        combined.unshift({
          ...extraCreatedAsset,
          status: extraCreatedAsset.status || 'Available',
          category_name: extraCreatedAsset.category_name || item.category_name,
        });
      }
    }

    return combined.filter((a) => {
      if (!isAvailableStatus(a.status)) return false;

      const deptMatches = !deptId || String(a.dept_id) === String(deptId);
      if (!deptMatches) return false;

      if (item.category_id && a.category_id) {
        return String(a.category_id) === String(item.category_id);
      }

      return (
        item.category_name &&
        a.category_name &&
        a.category_name.trim().toLowerCase() ===
          String(item.category_name).trim().toLowerCase()
      );
    });
  };

  const activeRequester = useMemo(() => {
    if (!activeAdminReq || !Array.isArray(employees)) return null;
    const targetEmpId =
      activeAdminReq.rm_employee_id ||
      activeAdminReq.employee_id ||
      activeAdminReq.requester_id ||
      activeAdminReq.rm_id ||
      activeAdminReq.reporting_manager_id;
    if (targetEmpId) {
      const byId = employees.find((e) => String(e.employee_id) === String(targetEmpId));
      if (byId) return byId;
    }
    if (activeAdminReq.rm_name) {
      return employees.find(
        (e) => e.name?.toLowerCase() === String(activeAdminReq.rm_name).toLowerCase()
      );
    }
    return null;
  }, [activeAdminReq, employees]);

  const targetDeptId =
    activeAdminReq?.dept_id ||
    activeAdminReq?.department_id ||
    activeRequester?.department_id ||
    '';

  const targetDeptName = useMemo(
    () => resolveDeptName(targetDeptId),
    [targetDeptId, departments]
  );

  const matchingAvailableAssets = useMemo(
    () =>
      getMatchingAvailableAssetsForRequest(
        activeAdminReq,
        targetDeptId,
        assets,
        newlyCreatedAsset
      ),
    [activeAdminReq, assets, targetDeptId, newlyCreatedAsset]
  );

  const isItemGlowing = (item) => {
    if (seenRequestIds.includes(item.request_id)) return false;
    const reqTag = String(item.request_id || '');
    return historyLogs.some(
      (h) =>
        h.is_glowing &&
        (String(h.details || '').includes(reqTag) ||
          String(h.title || '').includes(reqTag))
    );
  };

  const handleOpenAdminRequest = (item) => {
    setActiveAdminReq(item);
    setNewlyCreatedAsset(null);
    setSeenRequestIds((prev) =>
      prev.includes(item.request_id) ? prev : [...prev, item.request_id]
    );

    const deptId = resolveDeptIdForRequest(item);
    const deptLabel = resolveDeptName(deptId);
    const autoTag = buildAutoAssetTag(item, deptLabel, deptId, assets);
    setNewAsset({ asset_tag: autoTag, serial_number: '' });

    const existingMatches = getMatchingAvailableAssetsForRequest(item, deptId, assets);
    if (existingMatches.length > 0) {
      setSelectedAssetId(existingMatches[0].asset_id);
      setShowCreateForm(false);
    } else {
      setSelectedAssetId('');
      setShowCreateForm(true);
    }
  };

  const handleToggleCreateForm = () => {
    setShowCreateForm((prev) => {
      const next = !prev;
      if (next && !newAsset.asset_tag) {
        setNewAsset((curr) => ({
          ...curr,
          asset_tag: buildAutoAssetTag(
            activeAdminReq,
            targetDeptName,
            targetDeptId,
            assets
          ),
        }));
      }
      return next;
    });
  };

  const handleCreateAssetForRequest = async (e) => {
    e.preventDefault();
    if (!activeAdminReq) return;

    if (!targetDeptId) {
      notify.warning('Cannot determine department for this request. Please assign department first.');
      return;
    }
    if (!activeAdminReq.category_id) {
      notify.warning('Request is missing category_id; please create the asset from Add Asset page.');
      return;
    }

    const finalTag =
      newAsset.asset_tag.trim() ||
      buildAutoAssetTag(activeAdminReq, targetDeptName, targetDeptId, assets);

    try {
      const createdRes = await createAsset({
        asset_tag: finalTag,
        serial_number: newAsset.serial_number.trim() || null,
        category_id: activeAdminReq.category_id,
        dept_id: targetDeptId,
        status: 'Available',
      }).unwrap();

      const createdRecord = createdRes?.data || createdRes || {};
      const createdId = createdRecord?.asset_id || createdRecord?.id || '';

      const normalizedAsset = {
        ...createdRecord,
        asset_id: createdId,
        asset_tag: createdRecord?.asset_tag || finalTag,
        serial_number:
          createdRecord?.serial_number ?? (newAsset.serial_number.trim() || null),
        category_id: createdRecord?.category_id || activeAdminReq.category_id,
        category_name: createdRecord?.category_name || activeAdminReq.category_name,
        dept_id: createdRecord?.dept_id || targetDeptId,
        status: 'Available',
      };

      if (createdId) {
        setNewlyCreatedAsset(normalizedAsset);
        setSelectedAssetId(createdId);
      }

      setShowCreateForm(false);
      setNewAsset({
        asset_tag: buildAutoAssetTag(
          activeAdminReq,
          targetDeptName,
          targetDeptId,
          [...(Array.isArray(assets) ? assets : []), normalizedAsset]
        ),
        serial_number: '',
      });

      await refetchAssets();
      notify.success(`Asset (${finalTag}) created and selected! Click Approve & Assign to assign it.`);
    } catch (err) {
      notify.error(err?.data?.error || 'Failed to create asset');
    }
  };

  const handleApproveAndAssign = async (item, assetIdToAssign) => {
    const effectiveAssetId =
      assetIdToAssign || selectedAssetId || newlyCreatedAsset?.asset_id || '';

    if (!effectiveAssetId) {
      notify.warning(
        'Please select an Available asset from this department or create one first before assigning.'
      );
      return;
    }

    try {
      await updateAdminRequestStatus({
        id: item.request_id,
        data: {
          status: 'Approved',
          admin_comment: 'Approved and assigned by Admin',
          asset_id: effectiveAssetId,
        },
      }).unwrap();

      await Promise.all([refetchAssets(), refetchAdminRequests()]);
      setActiveAdminReq(null);
      setSelectedAssetId('');
      setNewlyCreatedAsset(null);
      notify.success('Request approved and asset assigned successfully!');
    } catch (err) {
      notify.error(err?.data?.error || 'Failed to approve and assign asset');
    }
  };

  const handleAdminRequestAction = async (item, status) => {
    if (status === 'Approved') {
      handleOpenAdminRequest(item);
      return;
    }

    try {
      await updateAdminRequestStatus({
        id: item.request_id,
        data: {
          status,
          admin_comment: 'Rejected by Admin',
        },
      }).unwrap();

      await refetchAdminRequests();
      if (activeAdminReq?.request_id === item.request_id) {
        setActiveAdminReq(null);
      }
      notify.success(`Admin request ${status}`);
    } catch (err) {
      notify.error(err?.data?.error || 'Failed to update admin request');
    }
  };

  const isBusy = isUpdatingReq || isCreatingAsset;

  /* ---------------- Overview: tabs, counters and charts ---------------- */
  const navigate = useNavigate();
  const { data: categories } = useGetCategoriesQuery();
  const [tab, setTab] = useState('assets');

  const overview = useMemo(
    () =>
      buildOverview({
        assets,
        employees,
        departments,
        categories,
        vendors,
        pending: pendingAdminRequests,
      }),
    [assets, employees, departments, categories, vendors, pendingAdminRequests]
  );

  const tabCounts = {
    assets: overview.assets.total,
    departments: overview.departments.total,
    people: overview.people.total,
    requests: overview.requests.pending,
  };

  const requestColumns = [
    {
      key: 'rm',
      label: 'Reporting manager',
      render: (item) => (
        <span className="inline-flex items-center gap-2 font-semibold">
          {item.rm_name || activeRequester?.name || 'Reporting Manager'}
          {isItemGlowing(item) && (
            <span className="animate-pulse rounded-full bg-gold px-2 py-0.5 text-[11px] font-bold text-gold-ink">New</span>
          )}
        </span>
      ),
    },
    {
      key: 'for',
      label: 'For',
      render: (item) => item.target_employee_name || <span className="text-muted">Department stock</span>,
    },
    { key: 'dept', label: 'Department', render: (item) => resolveDeptName(item.dept_id) },
    { key: 'category_name', label: 'Category' },
    {
      key: 'reason',
      label: 'Reason',
      className: 'max-w-xs',
      render: (item) => <span className="line-clamp-2 text-muted">{item.reason || '—'}</span>,
    },
    { key: 'request_date', label: 'Sent', render: (item) => formatDate(item.request_date), className: 'whitespace-nowrap' },
    { key: 'status', label: 'Status', render: (item) => <StatusPill status={item.status} /> },
  ];

  return (
    <div>
      <PageHeader
        title="Overview"
        description="A live picture of your assets, departments and people. Click any chart to open the matching list."
      />

      {/* Tab bar with a counter on each tab */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-line" role="tablist">
        {TABS.map((t) => {
          const active = tab === t.value;
          return (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.value)}
              className={`-mb-px flex items-center gap-2.5 border-b-2 px-4 py-3 text-[15px] font-medium transition-colors ${
                active ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              {t.label}
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                  active
                    ? 'bg-brand text-brand-ink'
                    : t.value === 'requests' && tabCounts.requests > 0
                      ? 'bg-gold text-gold-ink'
                      : 'bg-ink/8 text-muted'
                }`}
              >
                {tabCounts[t.value]}
              </span>
            </button>
          );
        })}
      </div>

      {tab === 'assets' && <AssetsTab data={overview} go={navigate} />}
      {tab === 'departments' && <DepartmentsTab data={overview} go={navigate} />}
      {tab === 'people' && <PeopleTab data={overview} go={navigate} />}
      {tab === 'requests' && <RequestsTab data={overview} go={navigate} />}

      {/* Requests from Reporting Managers that need the Admin */}
      <Panel
        className="mt-8"
        title="Requests from Reporting Managers"
        subtitle={
          isLoadingAdminReqs
            ? 'Loading…'
            : `${pendingAdminRequests.length} waiting for review — open one to pick or create an asset and assign it.`
        }
      >
        <Table
          columns={requestColumns}
          data={isLoadingAdminReqs ? [] : pendingAdminRequests}
          rowKey={(item) => item.request_id}
          onRowClick={handleOpenAdminRequest}
          emptyText={isLoadingAdminReqs ? 'Loading…' : 'No pending requests from Reporting Managers.'}
          actions={(item) => (
            <span className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
              <Button size="sm" icon={IconAssign} onClick={() => handleOpenAdminRequest(item)}>
                Open & assign
              </Button>
              <Button
                size="sm"
                variant="danger-ghost"
                icon={IconXCircle}
                onClick={() => handleAdminRequestAction(item, 'Rejected')}
              >
                Reject
              </Button>
            </span>
          )}
        />
      </Panel>

      {/* Review one request: pick an available asset (or create one) and assign it */}
      <Modal
        open={Boolean(activeAdminReq)}
        onClose={() => {
          setActiveAdminReq(null);
          setNewlyCreatedAsset(null);
        }}
        title="Review & assign"
        description="Pick an available asset from the department, or create one, then approve."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setActiveAdminReq(null);
                setNewlyCreatedAsset(null);
              }}
            >
              Close
            </Button>
            <Button
              variant="success"
              disabled={isBusy || !(selectedAssetId || newlyCreatedAsset?.asset_id)}
              onClick={() => handleApproveAndAssign(activeAdminReq, selectedAssetId || newlyCreatedAsset?.asset_id)}
            >
              {isUpdatingReq ? 'Assigning…' : 'Approve & assign'}
            </Button>
          </>
        }
      >
        {activeAdminReq && (
          <>
            <dl className="mb-5 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 rounded-lg bg-canvas p-4 text-sm">
              <dt className="text-muted">Reporting manager</dt>
              <dd className="font-medium">{activeAdminReq.rm_name || activeRequester?.name || 'Reporting Manager'}</dd>
              {activeAdminReq.target_employee_name && (
                <>
                  <dt className="text-muted">For employee</dt>
                  <dd className="font-medium">{activeAdminReq.target_employee_name}</dd>
                </>
              )}
              <dt className="text-muted">Department</dt>
              <dd className="font-medium">{targetDeptName}</dd>
              <dt className="text-muted">Category</dt>
              <dd className="font-medium">{activeAdminReq.category_name}</dd>
              <dt className="text-muted">Reason</dt>
              <dd>{activeAdminReq.reason || '—'}</dd>
            </dl>

            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">
                Available {activeAdminReq.category_name} in {targetDeptName}{' '}
                <span className="text-muted">({matchingAvailableAssets.length})</span>
              </p>
              <Button size="sm" variant="ghost" icon={IconPlus} onClick={handleToggleCreateForm}>
                {showCreateForm ? 'Hide create form' : 'Create asset in dept'}
              </Button>
            </div>

            {matchingAvailableAssets.length > 0 ? (
              <Select
                id="assignAssetSelect"
                value={selectedAssetId}
                onChange={(e) => setSelectedAssetId(e.target.value)}
                aria-label="Asset to assign"
              >
                <option value="">Select an available asset</option>
                {matchingAvailableAssets.map((a) => (
                  <option key={a.asset_id} value={a.asset_id}>
                    {a.asset_tag} ({a.serial_number || 'No SN'})
                  </option>
                ))}
              </Select>
            ) : (
              <p className="mb-3 rounded-lg border border-warning/25 bg-warning/8 px-3.5 py-3 text-sm text-warning">
                No available <strong>{activeAdminReq.category_name}</strong> in <strong>{targetDeptName}</strong>. Create one
                below first, then assign it.
              </p>
            )}

            {showCreateForm && (
              <form onSubmit={handleCreateAssetForRequest} className="mt-2 rounded-lg border border-line p-4">
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span className="font-semibold">
                    New {activeAdminReq.category_name} for {targetDeptName}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setNewAsset((curr) => ({
                        ...curr,
                        asset_tag: buildAutoAssetTag(activeAdminReq, targetDeptName, targetDeptId, assets),
                      }))
                    }
                    className="text-brand hover:underline"
                  >
                    Regenerate tag
                  </button>
                </div>
                <div className="grid gap-x-3 sm:grid-cols-2">
                  <Input
                    label="Asset tag"
                    required
                    placeholder="e.g. FIN-MON-001"
                    value={newAsset.asset_tag}
                    onChange={(e) => setNewAsset({ ...newAsset, asset_tag: e.target.value })}
                  />
                  <Input
                    label="Serial number"
                    placeholder="Optional"
                    value={newAsset.serial_number}
                    onChange={(e) => setNewAsset({ ...newAsset, serial_number: e.target.value })}
                  />
                </div>
                <Button type="submit" size="sm" disabled={isCreatingAsset}>
                  {isCreatingAsset ? 'Creating…' : 'Create asset'}
                </Button>
              </form>
            )}
          </>
        )}
      </Modal>
    </div>
  );
};

export default Dashboard;
