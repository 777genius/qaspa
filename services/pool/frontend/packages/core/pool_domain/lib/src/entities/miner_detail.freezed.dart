// GENERATED CODE - DO NOT MODIFY BY HAND
// coverage:ignore-file
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'miner_detail.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

// dart format off
T _$identity<T>(T value) => value;

/// @nodoc
mixin _$MinerDetail {

 String get address; bool get isStealth; String get balance; String get totalEarned; String get totalPaid; double get currentHashrate; double get averageHashrate24h; int get activeWorkers; List<MinerWorker> get workers; int get shares24h; int get blocksFound; List<MinerBlock> get recentBlocks; List<MinerPayout> get recentPayouts; String get firstSeenAt; String? get lastShareAt; bool get isOnline;
/// Create a copy of MinerDetail
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$MinerDetailCopyWith<MinerDetail> get copyWith => _$MinerDetailCopyWithImpl<MinerDetail>(this as MinerDetail, _$identity);

  /// Serializes this MinerDetail to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is MinerDetail&&(identical(other.address, address) || other.address == address)&&(identical(other.isStealth, isStealth) || other.isStealth == isStealth)&&(identical(other.balance, balance) || other.balance == balance)&&(identical(other.totalEarned, totalEarned) || other.totalEarned == totalEarned)&&(identical(other.totalPaid, totalPaid) || other.totalPaid == totalPaid)&&(identical(other.currentHashrate, currentHashrate) || other.currentHashrate == currentHashrate)&&(identical(other.averageHashrate24h, averageHashrate24h) || other.averageHashrate24h == averageHashrate24h)&&(identical(other.activeWorkers, activeWorkers) || other.activeWorkers == activeWorkers)&&const DeepCollectionEquality().equals(other.workers, workers)&&(identical(other.shares24h, shares24h) || other.shares24h == shares24h)&&(identical(other.blocksFound, blocksFound) || other.blocksFound == blocksFound)&&const DeepCollectionEquality().equals(other.recentBlocks, recentBlocks)&&const DeepCollectionEquality().equals(other.recentPayouts, recentPayouts)&&(identical(other.firstSeenAt, firstSeenAt) || other.firstSeenAt == firstSeenAt)&&(identical(other.lastShareAt, lastShareAt) || other.lastShareAt == lastShareAt)&&(identical(other.isOnline, isOnline) || other.isOnline == isOnline));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,address,isStealth,balance,totalEarned,totalPaid,currentHashrate,averageHashrate24h,activeWorkers,const DeepCollectionEquality().hash(workers),shares24h,blocksFound,const DeepCollectionEquality().hash(recentBlocks),const DeepCollectionEquality().hash(recentPayouts),firstSeenAt,lastShareAt,isOnline);

@override
String toString() {
  return 'MinerDetail(address: $address, isStealth: $isStealth, balance: $balance, totalEarned: $totalEarned, totalPaid: $totalPaid, currentHashrate: $currentHashrate, averageHashrate24h: $averageHashrate24h, activeWorkers: $activeWorkers, workers: $workers, shares24h: $shares24h, blocksFound: $blocksFound, recentBlocks: $recentBlocks, recentPayouts: $recentPayouts, firstSeenAt: $firstSeenAt, lastShareAt: $lastShareAt, isOnline: $isOnline)';
}


}

/// @nodoc
abstract mixin class $MinerDetailCopyWith<$Res>  {
  factory $MinerDetailCopyWith(MinerDetail value, $Res Function(MinerDetail) _then) = _$MinerDetailCopyWithImpl;
@useResult
$Res call({
 String address, bool isStealth, String balance, String totalEarned, String totalPaid, double currentHashrate, double averageHashrate24h, int activeWorkers, List<MinerWorker> workers, int shares24h, int blocksFound, List<MinerBlock> recentBlocks, List<MinerPayout> recentPayouts, String firstSeenAt, String? lastShareAt, bool isOnline
});




}
/// @nodoc
class _$MinerDetailCopyWithImpl<$Res>
    implements $MinerDetailCopyWith<$Res> {
  _$MinerDetailCopyWithImpl(this._self, this._then);

  final MinerDetail _self;
  final $Res Function(MinerDetail) _then;

/// Create a copy of MinerDetail
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? address = null,Object? isStealth = null,Object? balance = null,Object? totalEarned = null,Object? totalPaid = null,Object? currentHashrate = null,Object? averageHashrate24h = null,Object? activeWorkers = null,Object? workers = null,Object? shares24h = null,Object? blocksFound = null,Object? recentBlocks = null,Object? recentPayouts = null,Object? firstSeenAt = null,Object? lastShareAt = freezed,Object? isOnline = null,}) {
  return _then(_self.copyWith(
address: null == address ? _self.address : address // ignore: cast_nullable_to_non_nullable
as String,isStealth: null == isStealth ? _self.isStealth : isStealth // ignore: cast_nullable_to_non_nullable
as bool,balance: null == balance ? _self.balance : balance // ignore: cast_nullable_to_non_nullable
as String,totalEarned: null == totalEarned ? _self.totalEarned : totalEarned // ignore: cast_nullable_to_non_nullable
as String,totalPaid: null == totalPaid ? _self.totalPaid : totalPaid // ignore: cast_nullable_to_non_nullable
as String,currentHashrate: null == currentHashrate ? _self.currentHashrate : currentHashrate // ignore: cast_nullable_to_non_nullable
as double,averageHashrate24h: null == averageHashrate24h ? _self.averageHashrate24h : averageHashrate24h // ignore: cast_nullable_to_non_nullable
as double,activeWorkers: null == activeWorkers ? _self.activeWorkers : activeWorkers // ignore: cast_nullable_to_non_nullable
as int,workers: null == workers ? _self.workers : workers // ignore: cast_nullable_to_non_nullable
as List<MinerWorker>,shares24h: null == shares24h ? _self.shares24h : shares24h // ignore: cast_nullable_to_non_nullable
as int,blocksFound: null == blocksFound ? _self.blocksFound : blocksFound // ignore: cast_nullable_to_non_nullable
as int,recentBlocks: null == recentBlocks ? _self.recentBlocks : recentBlocks // ignore: cast_nullable_to_non_nullable
as List<MinerBlock>,recentPayouts: null == recentPayouts ? _self.recentPayouts : recentPayouts // ignore: cast_nullable_to_non_nullable
as List<MinerPayout>,firstSeenAt: null == firstSeenAt ? _self.firstSeenAt : firstSeenAt // ignore: cast_nullable_to_non_nullable
as String,lastShareAt: freezed == lastShareAt ? _self.lastShareAt : lastShareAt // ignore: cast_nullable_to_non_nullable
as String?,isOnline: null == isOnline ? _self.isOnline : isOnline // ignore: cast_nullable_to_non_nullable
as bool,
  ));
}

}


/// Adds pattern-matching-related methods to [MinerDetail].
extension MinerDetailPatterns on MinerDetail {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _MinerDetail value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _MinerDetail() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _MinerDetail value)  $default,){
final _that = this;
switch (_that) {
case _MinerDetail():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _MinerDetail value)?  $default,){
final _that = this;
switch (_that) {
case _MinerDetail() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( String address,  bool isStealth,  String balance,  String totalEarned,  String totalPaid,  double currentHashrate,  double averageHashrate24h,  int activeWorkers,  List<MinerWorker> workers,  int shares24h,  int blocksFound,  List<MinerBlock> recentBlocks,  List<MinerPayout> recentPayouts,  String firstSeenAt,  String? lastShareAt,  bool isOnline)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _MinerDetail() when $default != null:
return $default(_that.address,_that.isStealth,_that.balance,_that.totalEarned,_that.totalPaid,_that.currentHashrate,_that.averageHashrate24h,_that.activeWorkers,_that.workers,_that.shares24h,_that.blocksFound,_that.recentBlocks,_that.recentPayouts,_that.firstSeenAt,_that.lastShareAt,_that.isOnline);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( String address,  bool isStealth,  String balance,  String totalEarned,  String totalPaid,  double currentHashrate,  double averageHashrate24h,  int activeWorkers,  List<MinerWorker> workers,  int shares24h,  int blocksFound,  List<MinerBlock> recentBlocks,  List<MinerPayout> recentPayouts,  String firstSeenAt,  String? lastShareAt,  bool isOnline)  $default,) {final _that = this;
switch (_that) {
case _MinerDetail():
return $default(_that.address,_that.isStealth,_that.balance,_that.totalEarned,_that.totalPaid,_that.currentHashrate,_that.averageHashrate24h,_that.activeWorkers,_that.workers,_that.shares24h,_that.blocksFound,_that.recentBlocks,_that.recentPayouts,_that.firstSeenAt,_that.lastShareAt,_that.isOnline);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( String address,  bool isStealth,  String balance,  String totalEarned,  String totalPaid,  double currentHashrate,  double averageHashrate24h,  int activeWorkers,  List<MinerWorker> workers,  int shares24h,  int blocksFound,  List<MinerBlock> recentBlocks,  List<MinerPayout> recentPayouts,  String firstSeenAt,  String? lastShareAt,  bool isOnline)?  $default,) {final _that = this;
switch (_that) {
case _MinerDetail() when $default != null:
return $default(_that.address,_that.isStealth,_that.balance,_that.totalEarned,_that.totalPaid,_that.currentHashrate,_that.averageHashrate24h,_that.activeWorkers,_that.workers,_that.shares24h,_that.blocksFound,_that.recentBlocks,_that.recentPayouts,_that.firstSeenAt,_that.lastShareAt,_that.isOnline);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _MinerDetail extends MinerDetail {
  const _MinerDetail({required this.address, required this.isStealth, required this.balance, required this.totalEarned, required this.totalPaid, required this.currentHashrate, required this.averageHashrate24h, required this.activeWorkers, required final  List<MinerWorker> workers, required this.shares24h, required this.blocksFound, required final  List<MinerBlock> recentBlocks, required final  List<MinerPayout> recentPayouts, required this.firstSeenAt, this.lastShareAt, required this.isOnline}): _workers = workers,_recentBlocks = recentBlocks,_recentPayouts = recentPayouts,super._();
  factory _MinerDetail.fromJson(Map<String, dynamic> json) => _$MinerDetailFromJson(json);

@override final  String address;
@override final  bool isStealth;
@override final  String balance;
@override final  String totalEarned;
@override final  String totalPaid;
@override final  double currentHashrate;
@override final  double averageHashrate24h;
@override final  int activeWorkers;
 final  List<MinerWorker> _workers;
@override List<MinerWorker> get workers {
  if (_workers is EqualUnmodifiableListView) return _workers;
  // ignore: implicit_dynamic_type
  return EqualUnmodifiableListView(_workers);
}

@override final  int shares24h;
@override final  int blocksFound;
 final  List<MinerBlock> _recentBlocks;
@override List<MinerBlock> get recentBlocks {
  if (_recentBlocks is EqualUnmodifiableListView) return _recentBlocks;
  // ignore: implicit_dynamic_type
  return EqualUnmodifiableListView(_recentBlocks);
}

 final  List<MinerPayout> _recentPayouts;
@override List<MinerPayout> get recentPayouts {
  if (_recentPayouts is EqualUnmodifiableListView) return _recentPayouts;
  // ignore: implicit_dynamic_type
  return EqualUnmodifiableListView(_recentPayouts);
}

@override final  String firstSeenAt;
@override final  String? lastShareAt;
@override final  bool isOnline;

/// Create a copy of MinerDetail
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$MinerDetailCopyWith<_MinerDetail> get copyWith => __$MinerDetailCopyWithImpl<_MinerDetail>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$MinerDetailToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _MinerDetail&&(identical(other.address, address) || other.address == address)&&(identical(other.isStealth, isStealth) || other.isStealth == isStealth)&&(identical(other.balance, balance) || other.balance == balance)&&(identical(other.totalEarned, totalEarned) || other.totalEarned == totalEarned)&&(identical(other.totalPaid, totalPaid) || other.totalPaid == totalPaid)&&(identical(other.currentHashrate, currentHashrate) || other.currentHashrate == currentHashrate)&&(identical(other.averageHashrate24h, averageHashrate24h) || other.averageHashrate24h == averageHashrate24h)&&(identical(other.activeWorkers, activeWorkers) || other.activeWorkers == activeWorkers)&&const DeepCollectionEquality().equals(other._workers, _workers)&&(identical(other.shares24h, shares24h) || other.shares24h == shares24h)&&(identical(other.blocksFound, blocksFound) || other.blocksFound == blocksFound)&&const DeepCollectionEquality().equals(other._recentBlocks, _recentBlocks)&&const DeepCollectionEquality().equals(other._recentPayouts, _recentPayouts)&&(identical(other.firstSeenAt, firstSeenAt) || other.firstSeenAt == firstSeenAt)&&(identical(other.lastShareAt, lastShareAt) || other.lastShareAt == lastShareAt)&&(identical(other.isOnline, isOnline) || other.isOnline == isOnline));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,address,isStealth,balance,totalEarned,totalPaid,currentHashrate,averageHashrate24h,activeWorkers,const DeepCollectionEquality().hash(_workers),shares24h,blocksFound,const DeepCollectionEquality().hash(_recentBlocks),const DeepCollectionEquality().hash(_recentPayouts),firstSeenAt,lastShareAt,isOnline);

@override
String toString() {
  return 'MinerDetail(address: $address, isStealth: $isStealth, balance: $balance, totalEarned: $totalEarned, totalPaid: $totalPaid, currentHashrate: $currentHashrate, averageHashrate24h: $averageHashrate24h, activeWorkers: $activeWorkers, workers: $workers, shares24h: $shares24h, blocksFound: $blocksFound, recentBlocks: $recentBlocks, recentPayouts: $recentPayouts, firstSeenAt: $firstSeenAt, lastShareAt: $lastShareAt, isOnline: $isOnline)';
}


}

/// @nodoc
abstract mixin class _$MinerDetailCopyWith<$Res> implements $MinerDetailCopyWith<$Res> {
  factory _$MinerDetailCopyWith(_MinerDetail value, $Res Function(_MinerDetail) _then) = __$MinerDetailCopyWithImpl;
@override @useResult
$Res call({
 String address, bool isStealth, String balance, String totalEarned, String totalPaid, double currentHashrate, double averageHashrate24h, int activeWorkers, List<MinerWorker> workers, int shares24h, int blocksFound, List<MinerBlock> recentBlocks, List<MinerPayout> recentPayouts, String firstSeenAt, String? lastShareAt, bool isOnline
});




}
/// @nodoc
class __$MinerDetailCopyWithImpl<$Res>
    implements _$MinerDetailCopyWith<$Res> {
  __$MinerDetailCopyWithImpl(this._self, this._then);

  final _MinerDetail _self;
  final $Res Function(_MinerDetail) _then;

/// Create a copy of MinerDetail
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? address = null,Object? isStealth = null,Object? balance = null,Object? totalEarned = null,Object? totalPaid = null,Object? currentHashrate = null,Object? averageHashrate24h = null,Object? activeWorkers = null,Object? workers = null,Object? shares24h = null,Object? blocksFound = null,Object? recentBlocks = null,Object? recentPayouts = null,Object? firstSeenAt = null,Object? lastShareAt = freezed,Object? isOnline = null,}) {
  return _then(_MinerDetail(
address: null == address ? _self.address : address // ignore: cast_nullable_to_non_nullable
as String,isStealth: null == isStealth ? _self.isStealth : isStealth // ignore: cast_nullable_to_non_nullable
as bool,balance: null == balance ? _self.balance : balance // ignore: cast_nullable_to_non_nullable
as String,totalEarned: null == totalEarned ? _self.totalEarned : totalEarned // ignore: cast_nullable_to_non_nullable
as String,totalPaid: null == totalPaid ? _self.totalPaid : totalPaid // ignore: cast_nullable_to_non_nullable
as String,currentHashrate: null == currentHashrate ? _self.currentHashrate : currentHashrate // ignore: cast_nullable_to_non_nullable
as double,averageHashrate24h: null == averageHashrate24h ? _self.averageHashrate24h : averageHashrate24h // ignore: cast_nullable_to_non_nullable
as double,activeWorkers: null == activeWorkers ? _self.activeWorkers : activeWorkers // ignore: cast_nullable_to_non_nullable
as int,workers: null == workers ? _self._workers : workers // ignore: cast_nullable_to_non_nullable
as List<MinerWorker>,shares24h: null == shares24h ? _self.shares24h : shares24h // ignore: cast_nullable_to_non_nullable
as int,blocksFound: null == blocksFound ? _self.blocksFound : blocksFound // ignore: cast_nullable_to_non_nullable
as int,recentBlocks: null == recentBlocks ? _self._recentBlocks : recentBlocks // ignore: cast_nullable_to_non_nullable
as List<MinerBlock>,recentPayouts: null == recentPayouts ? _self._recentPayouts : recentPayouts // ignore: cast_nullable_to_non_nullable
as List<MinerPayout>,firstSeenAt: null == firstSeenAt ? _self.firstSeenAt : firstSeenAt // ignore: cast_nullable_to_non_nullable
as String,lastShareAt: freezed == lastShareAt ? _self.lastShareAt : lastShareAt // ignore: cast_nullable_to_non_nullable
as String?,isOnline: null == isOnline ? _self.isOnline : isOnline // ignore: cast_nullable_to_non_nullable
as bool,
  ));
}


}


/// @nodoc
mixin _$MinerWorker {

 String get name; double get hashrate; int get sharesAccepted; int get sharesRejected; bool get isOnline; String? get lastShareAt;
/// Create a copy of MinerWorker
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$MinerWorkerCopyWith<MinerWorker> get copyWith => _$MinerWorkerCopyWithImpl<MinerWorker>(this as MinerWorker, _$identity);

  /// Serializes this MinerWorker to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is MinerWorker&&(identical(other.name, name) || other.name == name)&&(identical(other.hashrate, hashrate) || other.hashrate == hashrate)&&(identical(other.sharesAccepted, sharesAccepted) || other.sharesAccepted == sharesAccepted)&&(identical(other.sharesRejected, sharesRejected) || other.sharesRejected == sharesRejected)&&(identical(other.isOnline, isOnline) || other.isOnline == isOnline)&&(identical(other.lastShareAt, lastShareAt) || other.lastShareAt == lastShareAt));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,name,hashrate,sharesAccepted,sharesRejected,isOnline,lastShareAt);

@override
String toString() {
  return 'MinerWorker(name: $name, hashrate: $hashrate, sharesAccepted: $sharesAccepted, sharesRejected: $sharesRejected, isOnline: $isOnline, lastShareAt: $lastShareAt)';
}


}

/// @nodoc
abstract mixin class $MinerWorkerCopyWith<$Res>  {
  factory $MinerWorkerCopyWith(MinerWorker value, $Res Function(MinerWorker) _then) = _$MinerWorkerCopyWithImpl;
@useResult
$Res call({
 String name, double hashrate, int sharesAccepted, int sharesRejected, bool isOnline, String? lastShareAt
});




}
/// @nodoc
class _$MinerWorkerCopyWithImpl<$Res>
    implements $MinerWorkerCopyWith<$Res> {
  _$MinerWorkerCopyWithImpl(this._self, this._then);

  final MinerWorker _self;
  final $Res Function(MinerWorker) _then;

/// Create a copy of MinerWorker
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? name = null,Object? hashrate = null,Object? sharesAccepted = null,Object? sharesRejected = null,Object? isOnline = null,Object? lastShareAt = freezed,}) {
  return _then(_self.copyWith(
name: null == name ? _self.name : name // ignore: cast_nullable_to_non_nullable
as String,hashrate: null == hashrate ? _self.hashrate : hashrate // ignore: cast_nullable_to_non_nullable
as double,sharesAccepted: null == sharesAccepted ? _self.sharesAccepted : sharesAccepted // ignore: cast_nullable_to_non_nullable
as int,sharesRejected: null == sharesRejected ? _self.sharesRejected : sharesRejected // ignore: cast_nullable_to_non_nullable
as int,isOnline: null == isOnline ? _self.isOnline : isOnline // ignore: cast_nullable_to_non_nullable
as bool,lastShareAt: freezed == lastShareAt ? _self.lastShareAt : lastShareAt // ignore: cast_nullable_to_non_nullable
as String?,
  ));
}

}


/// Adds pattern-matching-related methods to [MinerWorker].
extension MinerWorkerPatterns on MinerWorker {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _MinerWorker value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _MinerWorker() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _MinerWorker value)  $default,){
final _that = this;
switch (_that) {
case _MinerWorker():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _MinerWorker value)?  $default,){
final _that = this;
switch (_that) {
case _MinerWorker() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( String name,  double hashrate,  int sharesAccepted,  int sharesRejected,  bool isOnline,  String? lastShareAt)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _MinerWorker() when $default != null:
return $default(_that.name,_that.hashrate,_that.sharesAccepted,_that.sharesRejected,_that.isOnline,_that.lastShareAt);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( String name,  double hashrate,  int sharesAccepted,  int sharesRejected,  bool isOnline,  String? lastShareAt)  $default,) {final _that = this;
switch (_that) {
case _MinerWorker():
return $default(_that.name,_that.hashrate,_that.sharesAccepted,_that.sharesRejected,_that.isOnline,_that.lastShareAt);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( String name,  double hashrate,  int sharesAccepted,  int sharesRejected,  bool isOnline,  String? lastShareAt)?  $default,) {final _that = this;
switch (_that) {
case _MinerWorker() when $default != null:
return $default(_that.name,_that.hashrate,_that.sharesAccepted,_that.sharesRejected,_that.isOnline,_that.lastShareAt);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _MinerWorker implements MinerWorker {
  const _MinerWorker({required this.name, required this.hashrate, required this.sharesAccepted, required this.sharesRejected, required this.isOnline, this.lastShareAt});
  factory _MinerWorker.fromJson(Map<String, dynamic> json) => _$MinerWorkerFromJson(json);

@override final  String name;
@override final  double hashrate;
@override final  int sharesAccepted;
@override final  int sharesRejected;
@override final  bool isOnline;
@override final  String? lastShareAt;

/// Create a copy of MinerWorker
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$MinerWorkerCopyWith<_MinerWorker> get copyWith => __$MinerWorkerCopyWithImpl<_MinerWorker>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$MinerWorkerToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _MinerWorker&&(identical(other.name, name) || other.name == name)&&(identical(other.hashrate, hashrate) || other.hashrate == hashrate)&&(identical(other.sharesAccepted, sharesAccepted) || other.sharesAccepted == sharesAccepted)&&(identical(other.sharesRejected, sharesRejected) || other.sharesRejected == sharesRejected)&&(identical(other.isOnline, isOnline) || other.isOnline == isOnline)&&(identical(other.lastShareAt, lastShareAt) || other.lastShareAt == lastShareAt));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,name,hashrate,sharesAccepted,sharesRejected,isOnline,lastShareAt);

@override
String toString() {
  return 'MinerWorker(name: $name, hashrate: $hashrate, sharesAccepted: $sharesAccepted, sharesRejected: $sharesRejected, isOnline: $isOnline, lastShareAt: $lastShareAt)';
}


}

/// @nodoc
abstract mixin class _$MinerWorkerCopyWith<$Res> implements $MinerWorkerCopyWith<$Res> {
  factory _$MinerWorkerCopyWith(_MinerWorker value, $Res Function(_MinerWorker) _then) = __$MinerWorkerCopyWithImpl;
@override @useResult
$Res call({
 String name, double hashrate, int sharesAccepted, int sharesRejected, bool isOnline, String? lastShareAt
});




}
/// @nodoc
class __$MinerWorkerCopyWithImpl<$Res>
    implements _$MinerWorkerCopyWith<$Res> {
  __$MinerWorkerCopyWithImpl(this._self, this._then);

  final _MinerWorker _self;
  final $Res Function(_MinerWorker) _then;

/// Create a copy of MinerWorker
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? name = null,Object? hashrate = null,Object? sharesAccepted = null,Object? sharesRejected = null,Object? isOnline = null,Object? lastShareAt = freezed,}) {
  return _then(_MinerWorker(
name: null == name ? _self.name : name // ignore: cast_nullable_to_non_nullable
as String,hashrate: null == hashrate ? _self.hashrate : hashrate // ignore: cast_nullable_to_non_nullable
as double,sharesAccepted: null == sharesAccepted ? _self.sharesAccepted : sharesAccepted // ignore: cast_nullable_to_non_nullable
as int,sharesRejected: null == sharesRejected ? _self.sharesRejected : sharesRejected // ignore: cast_nullable_to_non_nullable
as int,isOnline: null == isOnline ? _self.isOnline : isOnline // ignore: cast_nullable_to_non_nullable
as bool,lastShareAt: freezed == lastShareAt ? _self.lastShareAt : lastShareAt // ignore: cast_nullable_to_non_nullable
as String?,
  ));
}


}


/// @nodoc
mixin _$MinerBlock {

 String get hash; String get daaScore; String get reward; String get status; String get foundAt;
/// Create a copy of MinerBlock
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$MinerBlockCopyWith<MinerBlock> get copyWith => _$MinerBlockCopyWithImpl<MinerBlock>(this as MinerBlock, _$identity);

  /// Serializes this MinerBlock to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is MinerBlock&&(identical(other.hash, hash) || other.hash == hash)&&(identical(other.daaScore, daaScore) || other.daaScore == daaScore)&&(identical(other.reward, reward) || other.reward == reward)&&(identical(other.status, status) || other.status == status)&&(identical(other.foundAt, foundAt) || other.foundAt == foundAt));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,hash,daaScore,reward,status,foundAt);

@override
String toString() {
  return 'MinerBlock(hash: $hash, daaScore: $daaScore, reward: $reward, status: $status, foundAt: $foundAt)';
}


}

/// @nodoc
abstract mixin class $MinerBlockCopyWith<$Res>  {
  factory $MinerBlockCopyWith(MinerBlock value, $Res Function(MinerBlock) _then) = _$MinerBlockCopyWithImpl;
@useResult
$Res call({
 String hash, String daaScore, String reward, String status, String foundAt
});




}
/// @nodoc
class _$MinerBlockCopyWithImpl<$Res>
    implements $MinerBlockCopyWith<$Res> {
  _$MinerBlockCopyWithImpl(this._self, this._then);

  final MinerBlock _self;
  final $Res Function(MinerBlock) _then;

/// Create a copy of MinerBlock
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? hash = null,Object? daaScore = null,Object? reward = null,Object? status = null,Object? foundAt = null,}) {
  return _then(_self.copyWith(
hash: null == hash ? _self.hash : hash // ignore: cast_nullable_to_non_nullable
as String,daaScore: null == daaScore ? _self.daaScore : daaScore // ignore: cast_nullable_to_non_nullable
as String,reward: null == reward ? _self.reward : reward // ignore: cast_nullable_to_non_nullable
as String,status: null == status ? _self.status : status // ignore: cast_nullable_to_non_nullable
as String,foundAt: null == foundAt ? _self.foundAt : foundAt // ignore: cast_nullable_to_non_nullable
as String,
  ));
}

}


/// Adds pattern-matching-related methods to [MinerBlock].
extension MinerBlockPatterns on MinerBlock {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _MinerBlock value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _MinerBlock() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _MinerBlock value)  $default,){
final _that = this;
switch (_that) {
case _MinerBlock():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _MinerBlock value)?  $default,){
final _that = this;
switch (_that) {
case _MinerBlock() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( String hash,  String daaScore,  String reward,  String status,  String foundAt)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _MinerBlock() when $default != null:
return $default(_that.hash,_that.daaScore,_that.reward,_that.status,_that.foundAt);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( String hash,  String daaScore,  String reward,  String status,  String foundAt)  $default,) {final _that = this;
switch (_that) {
case _MinerBlock():
return $default(_that.hash,_that.daaScore,_that.reward,_that.status,_that.foundAt);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( String hash,  String daaScore,  String reward,  String status,  String foundAt)?  $default,) {final _that = this;
switch (_that) {
case _MinerBlock() when $default != null:
return $default(_that.hash,_that.daaScore,_that.reward,_that.status,_that.foundAt);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _MinerBlock implements MinerBlock {
  const _MinerBlock({required this.hash, required this.daaScore, required this.reward, required this.status, required this.foundAt});
  factory _MinerBlock.fromJson(Map<String, dynamic> json) => _$MinerBlockFromJson(json);

@override final  String hash;
@override final  String daaScore;
@override final  String reward;
@override final  String status;
@override final  String foundAt;

/// Create a copy of MinerBlock
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$MinerBlockCopyWith<_MinerBlock> get copyWith => __$MinerBlockCopyWithImpl<_MinerBlock>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$MinerBlockToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _MinerBlock&&(identical(other.hash, hash) || other.hash == hash)&&(identical(other.daaScore, daaScore) || other.daaScore == daaScore)&&(identical(other.reward, reward) || other.reward == reward)&&(identical(other.status, status) || other.status == status)&&(identical(other.foundAt, foundAt) || other.foundAt == foundAt));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,hash,daaScore,reward,status,foundAt);

@override
String toString() {
  return 'MinerBlock(hash: $hash, daaScore: $daaScore, reward: $reward, status: $status, foundAt: $foundAt)';
}


}

/// @nodoc
abstract mixin class _$MinerBlockCopyWith<$Res> implements $MinerBlockCopyWith<$Res> {
  factory _$MinerBlockCopyWith(_MinerBlock value, $Res Function(_MinerBlock) _then) = __$MinerBlockCopyWithImpl;
@override @useResult
$Res call({
 String hash, String daaScore, String reward, String status, String foundAt
});




}
/// @nodoc
class __$MinerBlockCopyWithImpl<$Res>
    implements _$MinerBlockCopyWith<$Res> {
  __$MinerBlockCopyWithImpl(this._self, this._then);

  final _MinerBlock _self;
  final $Res Function(_MinerBlock) _then;

/// Create a copy of MinerBlock
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? hash = null,Object? daaScore = null,Object? reward = null,Object? status = null,Object? foundAt = null,}) {
  return _then(_MinerBlock(
hash: null == hash ? _self.hash : hash // ignore: cast_nullable_to_non_nullable
as String,daaScore: null == daaScore ? _self.daaScore : daaScore // ignore: cast_nullable_to_non_nullable
as String,reward: null == reward ? _self.reward : reward // ignore: cast_nullable_to_non_nullable
as String,status: null == status ? _self.status : status // ignore: cast_nullable_to_non_nullable
as String,foundAt: null == foundAt ? _self.foundAt : foundAt // ignore: cast_nullable_to_non_nullable
as String,
  ));
}


}


/// @nodoc
mixin _$MinerPayout {

@JsonKey(name: 'transactionId') String? get txId; String get amount; String get status; String get createdAt;
/// Create a copy of MinerPayout
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$MinerPayoutCopyWith<MinerPayout> get copyWith => _$MinerPayoutCopyWithImpl<MinerPayout>(this as MinerPayout, _$identity);

  /// Serializes this MinerPayout to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is MinerPayout&&(identical(other.txId, txId) || other.txId == txId)&&(identical(other.amount, amount) || other.amount == amount)&&(identical(other.status, status) || other.status == status)&&(identical(other.createdAt, createdAt) || other.createdAt == createdAt));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,txId,amount,status,createdAt);

@override
String toString() {
  return 'MinerPayout(txId: $txId, amount: $amount, status: $status, createdAt: $createdAt)';
}


}

/// @nodoc
abstract mixin class $MinerPayoutCopyWith<$Res>  {
  factory $MinerPayoutCopyWith(MinerPayout value, $Res Function(MinerPayout) _then) = _$MinerPayoutCopyWithImpl;
@useResult
$Res call({
@JsonKey(name: 'transactionId') String? txId, String amount, String status, String createdAt
});




}
/// @nodoc
class _$MinerPayoutCopyWithImpl<$Res>
    implements $MinerPayoutCopyWith<$Res> {
  _$MinerPayoutCopyWithImpl(this._self, this._then);

  final MinerPayout _self;
  final $Res Function(MinerPayout) _then;

/// Create a copy of MinerPayout
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? txId = freezed,Object? amount = null,Object? status = null,Object? createdAt = null,}) {
  return _then(_self.copyWith(
txId: freezed == txId ? _self.txId : txId // ignore: cast_nullable_to_non_nullable
as String?,amount: null == amount ? _self.amount : amount // ignore: cast_nullable_to_non_nullable
as String,status: null == status ? _self.status : status // ignore: cast_nullable_to_non_nullable
as String,createdAt: null == createdAt ? _self.createdAt : createdAt // ignore: cast_nullable_to_non_nullable
as String,
  ));
}

}


/// Adds pattern-matching-related methods to [MinerPayout].
extension MinerPayoutPatterns on MinerPayout {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _MinerPayout value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _MinerPayout() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _MinerPayout value)  $default,){
final _that = this;
switch (_that) {
case _MinerPayout():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _MinerPayout value)?  $default,){
final _that = this;
switch (_that) {
case _MinerPayout() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function(@JsonKey(name: 'transactionId')  String? txId,  String amount,  String status,  String createdAt)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _MinerPayout() when $default != null:
return $default(_that.txId,_that.amount,_that.status,_that.createdAt);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function(@JsonKey(name: 'transactionId')  String? txId,  String amount,  String status,  String createdAt)  $default,) {final _that = this;
switch (_that) {
case _MinerPayout():
return $default(_that.txId,_that.amount,_that.status,_that.createdAt);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function(@JsonKey(name: 'transactionId')  String? txId,  String amount,  String status,  String createdAt)?  $default,) {final _that = this;
switch (_that) {
case _MinerPayout() when $default != null:
return $default(_that.txId,_that.amount,_that.status,_that.createdAt);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _MinerPayout implements MinerPayout {
  const _MinerPayout({@JsonKey(name: 'transactionId') this.txId, required this.amount, required this.status, required this.createdAt});
  factory _MinerPayout.fromJson(Map<String, dynamic> json) => _$MinerPayoutFromJson(json);

@override@JsonKey(name: 'transactionId') final  String? txId;
@override final  String amount;
@override final  String status;
@override final  String createdAt;

/// Create a copy of MinerPayout
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$MinerPayoutCopyWith<_MinerPayout> get copyWith => __$MinerPayoutCopyWithImpl<_MinerPayout>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$MinerPayoutToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _MinerPayout&&(identical(other.txId, txId) || other.txId == txId)&&(identical(other.amount, amount) || other.amount == amount)&&(identical(other.status, status) || other.status == status)&&(identical(other.createdAt, createdAt) || other.createdAt == createdAt));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,txId,amount,status,createdAt);

@override
String toString() {
  return 'MinerPayout(txId: $txId, amount: $amount, status: $status, createdAt: $createdAt)';
}


}

/// @nodoc
abstract mixin class _$MinerPayoutCopyWith<$Res> implements $MinerPayoutCopyWith<$Res> {
  factory _$MinerPayoutCopyWith(_MinerPayout value, $Res Function(_MinerPayout) _then) = __$MinerPayoutCopyWithImpl;
@override @useResult
$Res call({
@JsonKey(name: 'transactionId') String? txId, String amount, String status, String createdAt
});




}
/// @nodoc
class __$MinerPayoutCopyWithImpl<$Res>
    implements _$MinerPayoutCopyWith<$Res> {
  __$MinerPayoutCopyWithImpl(this._self, this._then);

  final _MinerPayout _self;
  final $Res Function(_MinerPayout) _then;

/// Create a copy of MinerPayout
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? txId = freezed,Object? amount = null,Object? status = null,Object? createdAt = null,}) {
  return _then(_MinerPayout(
txId: freezed == txId ? _self.txId : txId // ignore: cast_nullable_to_non_nullable
as String?,amount: null == amount ? _self.amount : amount // ignore: cast_nullable_to_non_nullable
as String,status: null == status ? _self.status : status // ignore: cast_nullable_to_non_nullable
as String,createdAt: null == createdAt ? _self.createdAt : createdAt // ignore: cast_nullable_to_non_nullable
as String,
  ));
}


}

// dart format on
