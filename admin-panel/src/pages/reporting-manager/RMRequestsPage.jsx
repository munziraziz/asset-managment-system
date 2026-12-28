import React, { useState, useMemo } from 'react';
import {
  useGetPendingRequestsQuery,
  useUpdateRequestStatusMutation,
} from '../../features/requests/requestsApi';
import { useGetAvailableAssetsQuery } from '../../features/assignments/assignmentsApi';
import { useGetCategoriesQuery } from '../../features/categories/categoriesApi';
import { useGetEmployeesQuery } from '../../features/employees/employeesApi';
import { useGetDepartmentsQuery } from '../../features/departments/departmentsApi';
import {
  useSendAdminRequestMutation,
  useGetMyAdminRequestsQuery,
} from '../../features/adminRequests/adminRequestsApi';
import {
  useGetHistoryQuery,
  useGetFinesQuery,
  useIssueFineMutation,
} from '../../features/history/historyApi';
import {
  Button,
  Input,
  Modal,
  PageHeader,
  Panel,
  Select,
  StatusPill,
  Table,
  Textarea,
  IconCheckCircle,
  IconFine,
  IconPlus,
  IconSend,
  IconXCircle,
} from '../../components/ui';
import { formatDate } from '../../utils/format';
import { notify } from '../../components/ui/notify';

const getRequesterLabel = (reqItem) =>
  reqItem?.requester_name ||
  reqItem?.employee_name ||
  reqItem?.name ||
  `User #${reqItem?.employee_id || ''}`;

const getReqCategoryLabel = (reqItem, fallbackName = 'Asset') =>
  reqItem?.category_name || reqItem?.asset_name || fallbackName;

const buildFixedEmployeeMessage = (reqItem, categoryName) => {
  const catLabel = getReqCategoryLabel(reqItem, categoryName || 'Asset');
  if (reqItem) {
    return `Asset needed for ${getRequesterLabel(reqItem)} (${catLabel}). Please assign from central inventory.`;
  }
  return `Asset needed for department (${catLabel}). Please assign from central inventory.`;
};

const getAssetDisplayName = (asset) => {
  const tag = String(asset?.asset_tag || '').toUpperCase();
  const cat = String(asset?.category_name || '').trim().toLowerCase();

  if (tag.includes('MACBOOK')) return 'MacBook';
  if (tag.includes('LAP') || cat.includes('laptop')) return 'Laptop';
  if (tag.includes('PROJ') || cat.includes('projector')) return 'Projector';
  if (tag.includes('MON') || cat.includes('monitor')) return 'Monitor';
  if (tag.includes('CHAIR') || cat === 'chairs') return 'Chair';
  if (tag.includes('DESK') || cat === 'desks') return 'Desk';
  if (cat === 'furniture') return 'Furniture';
  if (cat === 'electronics') return 'Electronics';

  return asset?.category_name || asset?.asset_tag || 'Asset';
};

const RMRequestsPage = () => {
  const { data: pendingRequests, isLoading } = useGetPendingRequestsQuery(undefined, {
    pollingInterval: 3000,
  });
  const { data: requestHistory, refetch: refetchRequestHistory } = useGetHistoryQuery(
    undefined,
    { pollingInterval: 3000 }
  );
  const { data: availableAssets } = useGetAvailableAssetsQuery(undefined, {
    pollingInterval: 3000,
  });
  const { data: categories } = useGetCategoriesQuery();
  const { data: employees } = useGetEmployeesQuery(undefined, { pollingInterval: 3000 });
  const { data: departments } = useGetDepartmentsQuery(undefined, { pollingInterval: 3000 });
  const [updateStatus] = useUpdateRequestStatusMutation();

  const [sendAdminRequest] = useSendAdminRequestMutation();
  const {
    data: adminRequests,
    refetch: refetchMyAdminRequests,
  } = useGetMyAdminRequestsQuery(undefined, {
    pollingInterval: 3000,
  });

  const { data: finesData } = useGetFinesQuery(undefined, {
    pollingInterval: 3000,
  });
  const [issueFine, { isLoading: isIssuingFine }] = useIssueFineMutation();

  const [showModal, setShowModal] = useState(false);
  const [selectedReq, setSelectedReq] = useState(null);
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [rmComment, setRmComment] = useState('');

  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminCategoryId, setAdminCategoryId] = useState('');
  const [selectedAdminTargetReqId, setSelectedAdminTargetReqId] = useState('');
  const [fixedMessage, setFixedMessage] = useState('');
  const [extraReason, setExtraReason] = useState('');
  const [sentRequestIds, setSentRequestIds] = useState([]);
  const [recentActivityMap, setRecentActivityMap] = useState({});

  const [showFineModal, setShowFineModal] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [fineAmount, setFineAmount] = useState('');
  const [fineReason, setFineReason] = useState('');

  const recordActivity = (keys, timestamp = Date.now()) => {
    setRecentActivityMap((prev) => {
      const next = { ...prev };
      keys.filter(Boolean).forEach((k) => {
        next[String(k)] = timestamp;
      });
      return next;
    });
  };

  const getItemActivityTime = (item) => {
    const keys = [
      item?.request_id,
      item?.source_request_id,
      item?.fine_id,
      item?.target_employee_id && item?.category_id
        ? `${item.target_employee_id}::${item.category_id}`
        : null,
      item?.employee_id && item?.category_id
        ? `${item.employee_id}::${item.category_id}`
        : null,
    ].filter(Boolean);

    let maxLocal = 0;
    keys.forEach((k) => {
      if (recentActivityMap[String(k)] && recentActivityMap[String(k)] > maxLocal) {
        maxLocal = recentActivityMap[String(k)];
      }
    });

    if (maxLocal > 0) return maxLocal;

    const rawDate = item?.updated_at || item?.created_at || item?.request_date || item?.issued_at;
    const parsed = rawDate ? Date.parse(rawDate) : NaN;
    return Number.isNaN(parsed) ? 0 : parsed;
  };

  const sortLatestFirst = (list) => {
    if (!Array.isArray(list)) return [];
    return [...list].sort((a, b) => getItemActivityTime(b) - getItemActivityTime(a));
  };

  const currentEmployeeId = localStorage.getItem('employee_id');
  const currentUser = (employees || []).find(
    (e) => String(e.employee_id) === String(currentEmployeeId)
  );
  const rmDepartmentId = currentUser?.department_id || localStorage.getItem('department_id') || '';

  const deptMap = new Map(
    (departments || []).map((d) => [String(d.department_id), d.department_name || ''])
  );

  const getEmpDeptName = (emp) =>
    emp?.department_name || deptMap.get(String(emp?.department_id)) || 'General';

  const currentUserDeptName =
    currentUser?.department_name ||
    deptMap.get(String(rmDepartmentId)) ||
    'Not Assigned';

  const currentManagerName =
    currentUser?.name || localStorage.getItem('name') || 'Reporting Manager';

  const departmentEmployees = (employees || []).filter(
    (emp) => rmDepartmentId && String(emp.department_id) === String(rmDepartmentId)
  );

  const matchingCategoryAssets = useMemo(() => {
    if (!selectedReq?.category_id || !Array.isArray(availableAssets)) return [];
    return availableAssets.filter(
      (asset) =>
        String(asset.category_id) === String(selectedReq.category_id) &&
        String(asset.status || 'Available').trim().toLowerCase() === 'available'
    );
  }, [selectedReq, availableAssets]);

  const alreadySentMeta = useMemo(() => {
    const bySourceId = new Set(sentRequestIds.map(String));
    const byEmpAndCat = new Set();

    if (Array.isArray(adminRequests)) {
      adminRequests.forEach((ar) => {
        const st = String(ar.status || '').trim().toLowerCase();
        if (st === 'rejected' || st === 'cancelled') return;

        if (ar.source_request_id) {
          bySourceId.add(String(ar.source_request_id));
        }
        if (ar.target_employee_id && ar.category_id) {
          byEmpAndCat.add(`${String(ar.target_employee_id)}::${String(ar.category_id)}`);
        }
      });
    }

    return { bySourceId, byEmpAndCat };
  }, [adminRequests, sentRequestIds]);

  const isRequestAlreadySent = (reqItem) => {
    if (!reqItem) return false;
    if (reqItem.request_id && alreadySentMeta.bySourceId.has(String(reqItem.request_id))) {
      return true;
    }
    if (reqItem.employee_id && reqItem.category_id) {
      const key = `${String(reqItem.employee_id)}::${String(reqItem.category_id)}`;
      if (alreadySentMeta.byEmpAndCat.has(key)) {
        return true;
      }
    }
    return false;
  };

  const allUnsentPendingRequests = useMemo(() => {
    if (!Array.isArray(pendingRequests)) return [];
    return sortLatestFirst(pendingRequests.filter((r) => !isRequestAlreadySent(r)));
  }, [pendingRequests, alreadySentMeta, recentActivityMap]);

  const orderedAdminRequests = useMemo(
    () => sortLatestFirst(adminRequests),
    [adminRequests, recentActivityMap]
  );

  const orderedRequestHistory = useMemo(
    () => sortLatestFirst(Array.isArray(requestHistory) ? requestHistory : []),
    [requestHistory, recentActivityMap]
  );

  const fineLogs = useMemo(
    () =>
      sortLatestFirst(finesData).map((f) => ({
        id: f.fine_id,
        title: `Fine (Rs. ${f.amount}) for ${f.employee_name || 'Employee'} (${
          f.employee_department_name || currentUserDeptName
        }) — Issued by ${f.issued_by_name || currentManagerName}`,
        details: `Employee: ${f.employee_name || '-'} | Dept: ${
          f.employee_department_name || currentUserDeptName
        } | Amount: Rs. ${f.amount} | Reason: ${f.reason || '-'}`,
      })),
    [finesData, currentUserDeptName, currentManagerName, recentActivityMap]
  );

  const isCategoryAvailableInDept = (categoryId) => {
    if (!categoryId || !Array.isArray(availableAssets)) return false;
    return availableAssets.some(
      (asset) =>
        String(asset.category_id) === String(categoryId) &&
        String(asset.status || 'Available').trim().toLowerCase() === 'available'
    );
  };

  const applySelectedAdminTarget = (targetReq) => {
    if (!targetReq) {
      setSelectedReq(null);
      setAdminCategoryId('');
      setSelectedAdminTargetReqId('');
      setFixedMessage('');
      return;
    }

    const matchedCategory =
      categories?.find((c) => String(c.category_id) === String(targetReq.category_id)) || null;
    const catId = targetReq.category_id || matchedCategory?.category_id || '';
    const catName = matchedCategory?.category_name || targetReq.category_name || 'Asset';

    setSelectedReq(targetReq);
    setAdminCategoryId(catId);
    setSelectedAdminTargetReqId(String(targetReq.request_id));
    setFixedMessage(buildFixedEmployeeMessage(targetReq, catName));
  };

  const openAdminRequestModal = (reqItem = null) => {
    const initialTarget =
      (reqItem && !isRequestAlreadySent(reqItem) ? reqItem : null) ||
      allUnsentPendingRequests[0] ||
      null;

    applySelectedAdminTarget(initialTarget);
    setExtraReason('');
    setShowAdminModal(true);
  };

  const handleTargetRequestChange = (e) => {
    const chosenId = e.target.value;
    const foundReq =
      allUnsentPendingRequests.find((r) => String(r.request_id) === String(chosenId)) || null;
    applySelectedAdminTarget(foundReq);
  };

  const handleApprove = async (e) => {
    e.preventDefault();
    if (!selectedAssetId) {
      notify.warning('Please select a matching asset to assign');
      return;
    }

    const chosenAsset = matchingCategoryAssets.find(
      (a) => String(a.asset_id) === String(selectedAssetId)
    );
    if (!chosenAsset) {
      notify.warning('Selected asset does not match the requested category. Category cannot be changed.');
      return;
    }

    try {
      await updateStatus({
        id: selectedReq.request_id,
        data: { status: 'Approved', manager_comment: rmComment, asset_id: selectedAssetId },
      }).unwrap();

      recordActivity([
        selectedReq.request_id,
        selectedReq.employee_id && selectedReq.category_id
          ? `${selectedReq.employee_id}::${selectedReq.category_id}`
          : null,
      ]);

      await refetchRequestHistory();
      notify.success('Request Approved & Matching Asset Assigned!');
      setShowModal(false);
    } catch (err) {
      notify.error(err?.data?.error || 'Failed');
    }
  };

  const handleReject = async (reqRowOrId) => {
    const targetObj =
      typeof reqRowOrId === 'object' && reqRowOrId !== null
        ? reqRowOrId
        : (pendingRequests || []).find((r) => String(r.request_id) === String(reqRowOrId)) || {
            request_id: reqRowOrId,
          };

    const reason = window.prompt('Enter rejection reason (optional):');
    if (reason !== null) {
      const trimmed = reason.trim();
      const rmCommentText = trimmed
        ? `Rejected by Reporting Manager (${trimmed})`
        : 'Rejected by Reporting Manager';

      try {
        await updateStatus({
          id: targetObj.request_id,
          data: { status: 'Rejected', manager_comment: rmCommentText },
        }).unwrap();

        recordActivity([
          targetObj.request_id,
          targetObj.employee_id && targetObj.category_id
            ? `${targetObj.employee_id}::${targetObj.category_id}`
            : null,
        ]);

        await Promise.all([refetchMyAdminRequests(), refetchRequestHistory()]);
        notify.success('Rejected by Reporting Manager!');
      } catch (err) {
        notify.error(err?.data?.error || 'Failed to reject request');
      }
    }
  };

  const handleAdminRequest = async (e) => {
    e.preventDefault();
    const targetItem =
      selectedReq ||
      allUnsentPendingRequests.find(
        (r) => String(r.request_id) === String(selectedAdminTargetReqId)
      ) ||
      null;

    const effectiveCatId = adminCategoryId || targetItem?.category_id || '';
    if (!effectiveCatId) {
      notify.warning('Please select a pending request');
      return;
    }

    if (isCategoryAvailableInDept(effectiveCatId)) {
      notify.warning(
        'An asset in this category already exists as available in your department. You cannot request it from Admin—please select and assign it from your available department assets.'
      );
      return;
    }

    const combinedReason = extraReason.trim()
      ? `${fixedMessage} | Additional Reason: ${extraReason.trim()}`
      : fixedMessage;

    try {
      const created = await sendAdminRequest({
        category_id: effectiveCatId,
        reason: combinedReason,
        request_id: targetItem?.request_id || null,
        employee_id: targetItem?.employee_id || null,
      }).unwrap();

      if (targetItem?.request_id) {
        setSentRequestIds((prev) =>
          prev.includes(targetItem.request_id) ? prev : [...prev, targetItem.request_id]
        );
      }

      recordActivity([
        created?.data?.request_id,
        targetItem?.request_id,
        targetItem?.employee_id && effectiveCatId
          ? `${targetItem.employee_id}::${effectiveCatId}`
          : null,
      ]);

      await refetchMyAdminRequests();

      notify.success('Request sent to Admin!');
      setExtraReason('');
      setShowAdminModal(false);
    } catch (err) {
      notify.error(err?.data?.error || 'Failed');
    }
  };

  const handleIssueFine = async (e) => {
    e.preventDefault();
    if (!selectedEmployeeId || !fineAmount) {
      notify.warning('Please select a department member and enter fine amount');
      return;
    }

    try {
      const res = await issueFine({
        employee_id: selectedEmployeeId,
        amount: Number(fineAmount),
        reason: fineReason.trim() || '-',
      }).unwrap();

      recordActivity([res?.fine_id || res?.data?.fine_id]);
      setSelectedEmployeeId('');
      setFineAmount('');
      setFineReason('');
      setShowFineModal(false);
      notify.success('Fine issued and saved.');
    } catch (err) {
      notify.error(err?.data?.error || 'Failed to issue fine');
    }
  };

  const pendingList = Array.isArray(pendingRequests) ? pendingRequests : [];

  const pendingColumns = [
    {
      key: 'requester',
      label: 'Requester',
      render: (req) => (
        <div className="flex flex-col gap-1">
          <span className="font-semibold">{req.requester_name}</span>
          {isRequestAlreadySent(req) && (
            <StatusPill tone="info" className="self-start">
              Sent to Admin
            </StatusPill>
          )}
        </div>
      ),
    },
    { key: 'category_name', label: 'Category' },
    { key: 'reason', label: 'Employee reason', render: (req) => <span className="text-muted">{req.reason || '—'}</span> },
    {
      key: 'manager_comment',
      label: 'Manager comment',
      render: (req) => <span className="text-sm text-muted">{req.manager_comment || '—'}</span>,
    },
    { key: 'request_date', label: 'Requested', render: (req) => formatDate(req.request_date), className: 'whitespace-nowrap' },
  ];

  const adminColumns = [
    { key: 'category_name', label: 'Category', className: 'font-semibold' },
    { key: 'target', label: 'For', render: (ar) => ar.target_employee_name || <span className="text-muted">Department</span> },
    { key: 'reason', label: 'Reason', className: 'max-w-sm', render: (ar) => <span className="line-clamp-2 text-muted">{ar.reason || '—'}</span> },
    { key: 'status', label: 'Status', render: (ar) => <StatusPill status={ar.status} /> },
    { key: 'admin_comment', label: 'Admin comment', render: (ar) => <span className="text-sm text-muted">{ar.admin_comment || '—'}</span> },
  ];

  const historyColumns = [
    { key: 'requester_name', label: 'Requester', className: 'font-semibold' },
    { key: 'category_name', label: 'Category' },
    { key: 'status', label: 'Status', render: (item) => <StatusPill status={item.status} /> },
    {
      key: 'comment',
      label: 'RM comment',
      render: (item) => <span className="text-sm text-muted">{item.rm_comment || item.manager_comment || '—'}</span>,
    },
  ];

  const fineColumns = [
    { key: 'title', label: 'Fine', className: 'font-medium' },
    { key: 'details', label: 'Details', render: (f) => <span className="text-sm text-muted">{f.details || '—'}</span> },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Reporting manager"
        title="Requests"
        description={`Approve requests your managers forwarded and assign a matching asset, or ask Admin for one. Department: ${currentUserDeptName}.`}
        actions={
          <>
            <Button
              size="lg"
              variant="secondary"
              icon={IconFine}
              className="text-danger!"
              onClick={() => {
                setSelectedEmployeeId('');
                setShowFineModal(true);
              }}
            >
              Issue fine
            </Button>
            <Button size="lg" icon={IconPlus} onClick={() => openAdminRequestModal(allUnsentPendingRequests[0] || null)}>
              Request asset from Admin
            </Button>
          </>
        }
      />

      <Panel
        className="mb-6"
        title="Waiting for your decision"
        subtitle={isLoading ? 'Loading…' : `${pendingList.length} request${pendingList.length === 1 ? '' : 's'} approved by managers`}
      >
        <Table
          columns={pendingColumns}
          data={isLoading ? [] : pendingList}
          rowKey={(req) => req.request_id}
          emptyText={isLoading ? 'Loading…' : 'No pending requests.'}
          actions={(req) => (
            <>
              <Button
                size="sm"
                variant="success"
                icon={IconCheckCircle}
                onClick={() => {
                  setSelectedReq(req);
                  setSelectedAssetId('');
                  setRmComment('Approved by Reporting Manager');
                  setShowModal(true);
                }}
              >
                Approve
              </Button>
              <Button size="sm" variant="danger-ghost" icon={IconXCircle} onClick={() => handleReject(req)}>
                Reject
              </Button>
            </>
          )}
        />
      </Panel>

      {orderedAdminRequests.length > 0 && (
        <Panel className="mb-6" title="My requests to Admin" subtitle="Assets you asked Admin for, newest first.">
          <Table columns={adminColumns} data={orderedAdminRequests} rowKey={(ar) => ar.request_id} />
        </Panel>
      )}

      {orderedRequestHistory.length > 0 && (
        <Panel className="mb-6" title="Processed requests" subtitle="Requests you approved or rejected.">
          <Table columns={historyColumns} data={orderedRequestHistory} rowKey={(item) => item.request_id} />
        </Panel>
      )}

      <Panel title="Fines" subtitle="Fines issued in your department.">
        <Table
          columns={fineColumns}
          data={fineLogs}
          rowKey={(f, index) => f.id ?? index}
          emptyText="No fine updates yet."
        />
      </Panel>

      {/* APPROVE MODAL */}
      <Modal open={showModal} onClose={() => setShowModal(false)} title="Approve & assign asset">
        <dl className="mb-5 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 rounded-lg bg-canvas p-4 text-sm">
          <dt className="text-muted">For</dt>
          <dd className="font-semibold">{selectedReq?.requester_name}</dd>
          <dt className="text-muted">Category</dt>
          <dd className="font-medium">{selectedReq?.category_name} (cannot be changed)</dd>
          <dt className="text-muted">Employee reason</dt>
          <dd>{selectedReq?.reason || '—'}</dd>
        </dl>
        <form onSubmit={handleApprove}>
          <Select
            id="approveAssetSelect"
            name="asset_id"
            autoComplete="off"
            required
            label={`${selectedReq?.category_name || 'Matching'} asset to assign`}
            value={selectedAssetId}
            onChange={(e) => setSelectedAssetId(e.target.value)}
            hint={
              matchingCategoryAssets.length === 0
                ? `No available ${selectedReq?.category_name || 'category'} assets in your department — request one from Admin.`
                : undefined
            }
          >
            <option value="">Choose {selectedReq?.category_name || 'asset'}</option>
            {matchingCategoryAssets.map((asset) => (
              <option key={asset.asset_id} value={asset.asset_id}>
                {getAssetDisplayName(asset)} ({asset.asset_tag || asset.asset_id})
              </option>
            ))}
          </Select>
          <Textarea
            id="rmCommentTextarea"
            name="manager_comment"
            autoComplete="off"
            label="Your comment (RM)"
            value={rmComment}
            onChange={(e) => setRmComment(e.target.value)}
          />
          <div className="mt-4 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="success">
              Confirm approve
            </Button>
          </div>
        </form>
      </Modal>

      {/* ADMIN REQUEST MODAL */}
      <Modal
        open={showAdminModal}
        onClose={() => setShowAdminModal(false)}
        title="Request asset from Admin"
        description="Admin will assign an asset from central inventory to your department."
      >
        <form onSubmit={handleAdminRequest}>
          <Select
            id="adminTargetRequestSelect"
            name="target_request"
            autoComplete="off"
            required
            label={`Pending requests (${allUnsentPendingRequests.length})`}
            value={selectedAdminTargetReqId}
            onChange={handleTargetRequestChange}
          >
            <option value="">Select request</option>
            {allUnsentPendingRequests.map((r) => (
              <option key={r.request_id} value={String(r.request_id)}>
                {getRequesterLabel(r)} — {getReqCategoryLabel(r)} ("{r.reason || '-'}")
              </option>
            ))}
          </Select>
          <Select
            id="adminCategorySelect"
            name="category_id"
            autoComplete="off"
            required
            disabled
            label="Category (unchanged)"
            value={adminCategoryId}
            onChange={() => {}}
          >
            <option value="">Locked to the selected request</option>
            {categories?.map((c) => (
              <option key={c.category_id} value={c.category_id}>
                {c.category_name}
              </option>
            ))}
          </Select>
          <Input
            id="adminFixedMessageInput"
            name="fixed_message"
            autoComplete="off"
            label="Auto message (unchanged)"
            readOnly
            value={fixedMessage}
            className="bg-canvas! text-muted!"
          />
          <Textarea
            id="adminExtraReasonTextarea"
            name="extra_reason"
            autoComplete="off"
            label="Extra reason (optional)"
            value={extraReason}
            onChange={(e) => setExtraReason(e.target.value)}
            placeholder="Write any additional reason…"
          />
          <div className="mt-4 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowAdminModal(false)}>
              Cancel
            </Button>
            <Button type="submit" icon={IconSend} disabled={!selectedAdminTargetReqId}>
              Send request
            </Button>
          </div>
        </form>
      </Modal>

      {/* ISSUE FINE MODAL */}
      <Modal
        open={showFineModal}
        onClose={() => setShowFineModal(false)}
        title="Issue fine"
        description={`Department: ${currentUserDeptName}`}
      >
        <form onSubmit={handleIssueFine}>
          <Select
            id="finedEmployeeSelect"
            name="employee_id"
            autoComplete="off"
            required
            label={`${currentUserDeptName} members`}
            value={selectedEmployeeId}
            onChange={(e) => setSelectedEmployeeId(e.target.value)}
          >
            <option value="">Select member</option>
            {departmentEmployees.map((emp) => (
              <option key={emp.employee_id} value={emp.employee_id}>
                {emp.name} ({getEmpDeptName(emp)})
                {emp.designation ? ` — ${emp.designation}` : ''}
              </option>
            ))}
          </Select>
          <Input
            id="fineAmountInput"
            name="fineAmount"
            autoComplete="off"
            type="number"
            required
            min="1"
            label="Fine amount (Rs.)"
            value={fineAmount}
            onChange={(e) => setFineAmount(e.target.value)}
            placeholder="Enter amount"
          />
          <Textarea
            id="fineReasonTextarea"
            name="fineReason"
            autoComplete="off"
            label="Reason"
            value={fineReason}
            onChange={(e) => setFineReason(e.target.value)}
            placeholder="Reason for fine…"
          />
          <div className="mt-4 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowFineModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={isIssuingFine}>
              {isIssuingFine ? 'Submitting…' : 'Submit fine'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default RMRequestsPage;
