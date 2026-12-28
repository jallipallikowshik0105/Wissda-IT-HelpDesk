import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { fmt } from '../lib/format.js';
import { StatePill } from './Pills.jsx';

const ROLES = ['Admin', 'Technician', 'Viewer'];

export function UsersTab({ currentUser, onToast, onRefreshState }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Technician');
  const [password, setPassword] = useState('');

  const loadUsers = useCallback(async () => {
    try {
      setError('');
      setLoading(true);
      const res = await api.getUsers();
      setUsers(res.users || []);
    } catch (err) {
      setError(err?.message || 'Could not load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await api.createUser({ name, email, role, password });
      setUsers(res.users || []);
      setName('');
      setEmail('');
      setRole('Technician');
      setPassword('');
      onToast(res.toast || 'User added.');
      onRefreshState?.();
    } catch (err) {
      onToast(err?.message || 'Could not create user.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdate = async (id, patch) => {
    setBusy(true);
    try {
      const res = await api.updateUser(id, patch);
      setUsers(res.users || []);
      onToast(res.toast || 'User updated.');
      onRefreshState?.();
    } catch (err) {
      onToast(err?.message || 'Could not update user.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (u) => {
    const next = window.prompt(`Enter a new password for ${u.name} (min 6 characters):`);
    if (!next) return;
    await handleUpdate(u.id, { password: next });
  };

  const handleDelete = async (u) => {
    if (!window.confirm(`Remove user "${u.name}" (${u.email})?`)) return;
    setBusy(true);
    try {
      const res = await api.deleteUser(u.id);
      setUsers(res.users || []);
      onToast(res.toast || 'User removed.');
      onRefreshState?.();
    } catch (err) {
      onToast(err?.message || 'Could not delete user.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="st" style={{ gap: 20 }}>
      <section className="card st">
        <h2>Add user</h2>
        <p className="mute">
          <b>Admin:</b> full access, settings, users &amp; reply on any ticket.{' '}
          <b>Technician:</b> replies/resolves tickets assigned to them.{' '}
          <b>Viewer:</b> read-only access.
        </p>
        <form
          onSubmit={handleAdd}
          style={{
            display: 'grid',
            gap: 12,
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            alignItems: 'end',
          }}
        >
          <label className="f">
            <b>Full name</b>
            <input
              required
              placeholder="e.g. Sofia Reyes"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="f">
            <b>Email</b>
            <input
              type="email"
              required
              placeholder="name@wissda.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="f">
            <b>Role</b>
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="f">
            <b>Temporary password</b>
            <input
              type="password"
              required
              minLength={6}
              placeholder="Min 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <div>
            <button type="submit" className="b p" disabled={busy}>
              Add user
            </button>
          </div>
        </form>
      </section>

      <section className="card st">
        <div className="row sb">
          <h2>Team members ({users.length})</h2>
          <button type="button" className="b" disabled={loading} onClick={loadUsers}>
            Refresh
          </button>
        </div>

        {error && (
          <p style={{ color: '#B02E18', fontWeight: 600 }}>{error}</p>
        )}

        {loading ? (
          <p className="mute">Loading users...</p>
        ) : (
          <div className="scroll">
            <table style={{ minWidth: 760, fontSize: 15 }}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Created (IST)</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = String(u.id) === String(currentUser?.id);
                  return (
                    <tr key={u.id}>
                      <td>
                        <b>{u.name}</b>
                        {isSelf && (
                          <span className="mute" style={{ marginLeft: 6, fontSize: 13 }}>
                            (you)
                          </span>
                        )}
                      </td>
                      <td>{u.email}</td>
                      <td>
                        <select
                          aria-label={`Role for ${u.name}`}
                          value={u.role}
                          disabled={busy || isSelf}
                          style={{ minHeight: 36, padding: '4px 8px', width: 'auto' }}
                          onChange={(e) => handleUpdate(u.id, { role: e.target.value })}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <StatePill
                          text={u.active ? 'Active' : 'Disabled'}
                          state={u.active ? 'Resolved' : 'Closed'}
                        />
                      </td>
                      <td className="mute">{u.createdAt ? fmt(Date.parse(u.createdAt)) : '-'}</td>
                      <td>
                        <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                          <button
                            type="button"
                            className="b"
                            style={{ minHeight: 34, padding: '4px 10px', fontSize: 13 }}
                            disabled={busy}
                            onClick={() => handleResetPassword(u)}
                          >
                            Reset password
                          </button>
                          {!isSelf && (
                            <>
                              <button
                                type="button"
                                className="b"
                                style={{ minHeight: 34, padding: '4px 10px', fontSize: 13 }}
                                disabled={busy}
                                onClick={() => handleUpdate(u.id, { active: !u.active })}
                              >
                                {u.active ? 'Disable' : 'Enable'}
                              </button>
                              <button
                                type="button"
                                className="b o"
                                style={{ minHeight: 34, padding: '4px 10px', fontSize: 13 }}
                                disabled={busy}
                                onClick={() => handleDelete(u)}
                              >
                                Remove
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
